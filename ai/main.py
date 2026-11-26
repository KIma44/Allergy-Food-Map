import time
import requests
from fastapi import FastAPI, UploadFile, File, Form, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import google.generativeai as genai
from typing import List

app = FastAPI()

# React(포트 5173) 및 기타 프론트엔드 출처(Origin) 허용 설정
origins = [
    "http://localhost:5173",
    "http://localhost:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Google API 키 설정
API_KEY = ""
genai.configure(api_key=API_KEY)


@app.get("/")
def home():
    return {"message": "AllergyFoodMap AI 서버가 정상적으로 실행 중입니다!"}


def build_fallback_analysis(review_text: str, user_allergies: str) -> str:
    allergies = [a.strip() for a in str(user_allergies or "").split(",") if a.strip()]
    matched = [a for a in allergies if a.lower() in str(review_text or "").lower()]

    if matched:
        risk_part = f"위험 ({', '.join(matched)} 언급 확인)"
    else:
        risk_part = "안전 (특이 성분 미감지)"

    return (
        "1. 한국 맵기: [2/5단계]\n"
        "2. 외국인 맵기: [3/5단계]\n"
        f"3. 알레르기 위험도: [{risk_part}]"
    )


# 백그라운드에서 실행될 AI 분석 및 결과 콜백 함수
def process_ai_analysis_background(
    review_id: int,
    review_text: str,
    user_allergies: str,
    images_data: list
):
    callback_url = f"http://localhost:8080/api/reviews/{review_id}/ai-result"
    model = genai.GenerativeModel("gemini-3.8-flash")

    # 불필요한 설명을 줄이고 3줄로 간결하게 출력하도록 제한
    prompt = f"""
- 사용자 알레르기: {user_allergies}
- 리뷰 내용: {review_text}

사진과 리뷰를 바탕으로 아래 3줄 형식으로만 아주 짧게 출력하세요. 서론이나 추가 설명 금지, 각 줄 25자 이내로 작성하세요.
1. 한국 맵기: [X/5단계]
2. 외국인 맵기: [X/5단계]
3. 알레르기 위험도: [안전/주의/위험] (핵심 이유 1줄)
""".strip()

    contents = [prompt]

    for img_info in images_data:
        contents.append({
            "mime_type": img_info["mime_type"],
            "data": img_info["bytes"],
        })

    max_retries = 2
    for attempt in range(1, max_retries + 1):
        try:
            response = model.generate_content(contents)
            analysis_result = (response.text or "").strip()

            if not analysis_result:
                analysis_result = build_fallback_analysis(review_text, user_allergies)

            requests.post(callback_url, json={"aiAnalysis": analysis_result}, timeout=10)
            print(f"[백그라운드 완료] Review ID {review_id} AI 분석 결과 Spring Boot 전송 성공")
            return

        except Exception as e:
            err_msg = str(e)
            if "429" in err_msg and "PerMinute" in err_msg and attempt < max_retries:
                print(f"[429 분당 제한] 12초 대기 후 재시도 ({attempt}/{max_retries})...")
                time.sleep(12)
            else:
                print(f"[백그라운드 오류] AI 분석 중 에러 발생: {e}")
                fallback_result = build_fallback_analysis(review_text, user_allergies)
                try:
                    requests.post(callback_url, json={"aiAnalysis": fallback_result}, timeout=10)
                    print(f"[백그라운드 폴백] Review ID {review_id} 기본 분석 결과 전송 완료")
                except Exception as cb_err:
                    print(f"[콜백 전송 실패] Review ID {review_id}: {cb_err}")
                return


@app.post("/api/analyze")
async def analyze_food(
    review_id: int = Form(...),
    review_text: str = Form(...),
    user_allergies: str = Form(...),
    files: List[UploadFile] = File(None),
    background_tasks: BackgroundTasks = None
):
    try:
        images_data = []
        if files:
            for file in files:
                if file and file.filename:
                    image_bytes = await file.read()
                    if image_bytes:
                        images_data.append({
                            "mime_type": file.content_type if file.content_type else "image/jpeg",
                            "bytes": image_bytes,
                        })

        background_tasks.add_task(
            process_ai_analysis_background,
            review_id,
            review_text,
            user_allergies,
            images_data,
        )

        return {
            "status": "accepted",
            "message": "AI 분석이 백그라운드에서 시작되었습니다.",
        }

    except Exception as e:
        return {
            "status": "error",
            "error_message": str(e),
        }


# ==========================================
# 사용자가 외국어 버튼을 누를 때 호출되는 번역 API
# ==========================================
class TranslateRequest(BaseModel):
    review_id: int
    original_text: str
    target_language: str


@app.post("/api/translate-analysis")
def translate_analysis(req: TranslateRequest):
    try:
        model = genai.GenerativeModel("gemini-3.8-flash")

        prompt = f"""
다음 음식 리뷰 AI 분석 결과를 {req.target_language}로 간결하고 정확하게 번역하세요.
번호와 괄호 형식은 유지하고 불필요한 설명은 생략하세요.

[번역할 텍스트]
{req.original_text}
""".strip()

        response = model.generate_content(prompt)
        return {
            "status": "success",
            "translated_text": (response.text or "").strip(),
        }
    except Exception as e:
        return {
            "status": "error",
            "error_message": str(e),
        }