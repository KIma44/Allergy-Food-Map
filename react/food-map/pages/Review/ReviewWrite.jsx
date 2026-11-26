/** @jsxImportSource @emotion/react */
import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as s from './styles.js';
import api from '../../api/api.js';
import ReviewLayout from '../../Layout/ReviewLayout/ReviewLayout.jsx';
import { translateText } from '../../utils/translator.js';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  api.defaults?.baseURL ||
  'http://localhost:8080';

const resolveImageUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  if (/^(https?:\/\/|blob:|data:)/i.test(trimmed)) {
    return trimmed;
  }

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${API_BASE_URL.replace(/\/+$/, '')}${normalizedPath}`;
};

export function ReviewWrite() {
  const navigate = useNavigate();
  const location = useLocation();

  const place = location.state?.place;
  const review = location.state?.review;
  const isEdit = location.state?.isEdit || false;

  // 현재 설정된 언어 가져오기 ('ko' | 'en')
  const rawLang = localStorage.getItem('appLanguage');
  const currentLang = rawLang === 'en' ? 'en' : 'ko';

  const [rating, setRating] = useState(isEdit && review ? review.rating : 5);
  const [content, setContent] = useState(isEdit && review ? review.content : '');

  // 기존 서버 이미지 중 남겨둘 URL 목록
  const [existingImages, setExistingImages] = useState([]);
  // 새로 추가할 로컬 File 객체 목록
  const [newFiles, setNewFiles] = useState([]);
  // 미리보기 표시용 객체 목록 [{ id, src, originalUrl, isExisting, file }]
  const [previews, setPreviews] = useState([]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // 대상 장소 정보 바인딩
  const targetPlace = place || (review ? {
    id: review.restaurantId,
    place_name: review.restaurantName || '선택한 식당',
    road_address_name: review.address || ''
  } : null);

  // 💡 선택된 장소의 이름과 주소를 다국어로 번역하기 위한 상태
  const [translatedPlace, setTranslatedPlace] = useState(targetPlace);

  useEffect(() => {
    const translatePlaceInfo = async () => {
      if (!targetPlace) return;
      if (currentLang === 'ko') {
        setTranslatedPlace(targetPlace);
        return;
      }

      const rawName = targetPlace.place_name || targetPlace.name || '';
      const rawAddress = targetPlace.road_address_name || targetPlace.address || '';

      const [tName, tAddr] = await Promise.all([
        translateText(rawName, 'en'),
        translateText(rawAddress, 'en')
      ]);

      setTranslatedPlace({
        ...targetPlace,
        place_name: tName,
        road_address_name: tAddr,
        name: tName,
        address: tAddr
      });
    };

    translatePlaceInfo();
  }, [currentLang, targetPlace]);

  // 장소 정보가 없을 때 흰 화면 방지 및 이탈 처리
  useEffect(() => {
    if (!targetPlace) {
      const alertMsg =
        currentLang === 'en'
          ? 'No restaurant selected. Moving to the main page.'
          : '선택된 맛집 정보가 없습니다. 메인 페이지로 이동합니다.';
      alert(alertMsg);
      navigate('/', { replace: true });
    }
  }, [targetPlace, navigate, currentLang]);

  // [수정 모드] 기존 등록된 이미지 미리보기 세팅
  useEffect(() => {
    if (isEdit && review) {
      let rawUrls = [];
      if (Array.isArray(review.imageUrls)) {
        rawUrls = review.imageUrls;
      } else if (Array.isArray(review.images)) {
        rawUrls = review.images.map((img) =>
          typeof img === 'string' ? img : img?.imageUrl || img?.url || img?.path || ''
        );
      } else if (typeof review.imageUrl === 'string') {
        rawUrls = review.imageUrl.split(',').map((url) => url.trim());
      }

      const cleanedUrls = rawUrls
        .map((url) => resolveImageUrl(url))
        .filter(Boolean);

      setExistingImages(cleanedUrls);

      const initialPreviews = cleanedUrls.map((url, idx) => ({
        id: `existing-${idx}`,
        src: url,
        originalUrl: url,
        isExisting: true
      }));
      setPreviews(initialPreviews);
    }
  }, [isEdit, review]);

  if (!targetPlace) {
    return null;
  }

  const handleStarClick = (selectedRating) => {
    setRating(selectedRating);
  };

  // 이미지 추가 핸들러
  const handleImageChange = (e) => {
    const selectedFiles = Array.from(e.target.files);

    if (previews.length + selectedFiles.length > 5) {
      const maxMsg =
        currentLang === 'en'
          ? 'You can attach up to 5 photos.'
          : '사진은 최대 5장까지 첨부할 수 있습니다.';
      alert(maxMsg);
      return;
    }

    setNewFiles((prev) => [...prev, ...selectedFiles]);

    const newPreviewItems = selectedFiles.map((file, idx) => ({
      id: `new-${Date.now()}-${idx}`,
      src: URL.createObjectURL(file),
      file: file,
      isExisting: false
    }));

    setPreviews((prev) => [...prev, ...newPreviewItems]);
    e.target.value = '';
  };

  // 이미지 개별 삭제 핸들러
  const handleRemoveImage = (targetItem) => {
    if (!targetItem.isExisting && targetItem.src?.startsWith('blob:')) {
      URL.revokeObjectURL(targetItem.src);
    }

    if (targetItem.isExisting) {
      setExistingImages((prev) => prev.filter((url) => url !== targetItem.originalUrl));
    } else {
      setNewFiles((prev) => prev.filter((f) => f !== targetItem.file));
    }
    setPreviews((prev) => prev.filter((p) => p.id !== targetItem.id));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!content.trim()) {
      const contentMsg =
        currentLang === 'en'
          ? 'Please write your review content.'
          : '리뷰 내용을 작성해 주세요.';
      alert(contentMsg);
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();

      const reviewData = {
        placeId: targetPlace.id ? Number(targetPlace.id) : null,
        placeName: targetPlace.place_name || targetPlace.name || '',
        address: targetPlace.road_address_name || targetPlace.address || '',
        category: targetPlace.category_name || targetPlace.category || '',
        phone: targetPlace.phone || '',
        latitude: targetPlace.y ? parseFloat(targetPlace.y) : (targetPlace.latitude ? parseFloat(targetPlace.latitude) : null),
        longitude: targetPlace.x ? parseFloat(targetPlace.x) : (targetPlace.longitude ? parseFloat(targetPlace.longitude) : null),
        rating: Number(rating),
        content: content,
        keepImageUrls: existingImages
      };

      const jsonBlob = new Blob([JSON.stringify(reviewData)], { type: 'application/json' });
      formData.append('reviewDto', jsonBlob, 'reviewDto.json');

      newFiles.forEach((file) => {
        formData.append('images', file);
      });

      if (isEdit && review) {
        await api.put(`/api/reviews/${review.reviewId}`, formData);
        const successMsg =
          currentLang === 'en'
            ? 'Review successfully updated!'
            : '리뷰가 성공적으로 수정되었습니다!';
        alert(successMsg);
      } else {
        await api.post('/api/reviews', formData);
        const successMsg =
          currentLang === 'en'
            ? 'Review successfully registered!'
            : '리뷰가 성공적으로 등록되었습니다!';
        alert(successMsg);
      }

      navigate(-1);
    } catch (error) {
      console.error(isEdit ? '리뷰 수정 실패:' : '리뷰 등록 실패:', error);
      const errorMsg = isEdit
        ? (currentLang === 'en' ? 'Error updating review.' : '리뷰 수정 중 오류가 발생했습니다.')
        : (currentLang === 'en' ? 'Error registering review.' : '리뷰 등록 중 오류가 발생했습니다.');
      alert(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ReviewLayout>
      <div css={s.container}>
        <div css={s.header}>
          <h2>
            {isEdit
              ? (currentLang === 'en' ? 'Edit Review' : '리뷰 수정')
              : (currentLang === 'en' ? 'Write Review' : '리뷰 작성')}
          </h2>
          <button type="button" css={s.closeBtn} onClick={() => navigate(-1)}>✕</button>
        </div>

        <div css={s.placeCard}>
          <h3>{translatedPlace.place_name || translatedPlace.name}</h3>
          <p>{translatedPlace.road_address_name || translatedPlace.address}</p>
        </div>

        <form onSubmit={handleSubmit} css={s.form}>
          <div css={s.section}>
            <label css={s.label}>
              {currentLang === 'en' ? 'Rating' : '평점'}
            </label>
            <div css={s.starContainer}>
              {[1, 2, 3, 4, 5].map((star) => (
                <span
                  key={star}
                  css={s.star(star <= rating)}
                  onClick={() => handleStarClick(star)}
                >
                  ★
                </span>
              ))}
              <span css={s.ratingText}>
                {rating}{currentLang === 'en' ? ' pts' : '점'}
              </span>
            </div>
          </div>

          <div css={s.section}>
            <label css={s.label}>
              {currentLang === 'en' ? 'Review Content' : '리뷰 내용'}
            </label>
            <textarea
              css={s.textarea}
              rows="6"
              placeholder={
                currentLang === 'en'
                  ? 'Share your honest thoughts about the food, atmosphere, and service.'
                  : '음식의 맛, 분위기, 서비스 등에 대해 솔직하게 작성해 주세요.'
              }
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>

          <div css={s.section}>
            <label css={s.label}>
              {currentLang === 'en' ? 'Attach Photos (Max 5)' : '사진 첨부 (최대 5장)'}
            </label>
            <div css={s.imageUploadArea}>
              <label css={s.uploadBtn}>
                📷 {currentLang === 'en' ? 'Add Photo' : '사진 추가'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageChange}
                  style={{ display: 'none' }}
                />
              </label>

              <div css={s.previewList}>
                {previews.map((item) => (
                  <div key={item.id} css={s.previewItem}>
                    <img
                      src={item.src}
                      alt={currentLang === 'en' ? 'Review preview' : '리뷰 미리보기'}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                    <button
                      type="button"
                      css={s.removeBtn}
                      onClick={() => handleRemoveImage(item)}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <button type="submit" css={s.submitBtn} disabled={isSubmitting}>
            {isSubmitting
              ? (currentLang === 'en' ? 'Processing...' : '처리 중...')
              : isEdit
                ? (currentLang === 'en' ? 'Update' : '수정 완료')
                : (currentLang === 'en' ? 'Submit' : '작성 완료')}
          </button>
        </form>
      </div>
    </ReviewLayout>
  );
}

export default ReviewWrite;