export const translateText = async (text, targetLang) => {
  // 텍스트가 없거나 한국어로 요청한 경우, 또는 지원하지 않는 언어면 원문 반환
  if (!text || targetLang === 'ko') return text;

  // 1. 브라우저 캐시 확인 (중복 API 호출 방지)
  const cacheKey = `trans_${targetLang}_${text}`;
  const cached = localStorage.getItem(cacheKey);
  if (cached) return cached;

  try {
    // 2. MyMemory 무료 API 호출 (일일 5만자 무료, API 키 불필요)
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=ko|${targetLang}&de=capstone@example.com`;
    const res = await fetch(url);
    const data = await res.json();

    if (data && data.responseData && data.responseData.translatedText) {
      const translated = data.responseData.translatedText;
      // 3. 결과 캐싱
      localStorage.setItem(cacheKey, translated);
      return translated;
    }
    return text; // 번역 실패 시 원문 반환
  } catch (error) {
    console.error("Translation error:", error);
    return text;
  }
};