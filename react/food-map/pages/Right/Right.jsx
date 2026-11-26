/** @jsxImportSource @emotion/react */
import React, { useState, useEffect } from 'react';
import * as s from './styles.js';
import RightLayout from '../../Layout/RightLayout/RightLayout.jsx';
import { useNavigate } from 'react-router-dom';
import defaultProfileImg from '/profile/기본_프로필.png';
import api from '../../api/api.js';

import ReviewComment from '../Comments/ReviewComment.jsx';

const normalizeLang = (lang) => (lang === 'en' ? 'en' : 'ko');

// 1. getFullImageUrl 헬퍼 함수를 컴포넌트들보다 위쪽에 선언합니다.
const getFullImageUrl = (url) => {
  if (!url || url === 'undefined' || url === 'null') return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:')) return url;

  const base = api.defaults.baseURL && api.defaults.baseURL.startsWith('http')
    ? api.defaults.baseURL.replace(/\/api$/, '')
    : 'http://localhost:8080';
  return `${base}${url}`;
};

// MyMemory 무료 번역 API 유틸 함수
const translateText = async (text, targetLang) => {
  if (!text || targetLang !== 'en') return text;

  const cacheKey = `trans_${targetLang}_${text}`;
  const cached = localStorage.getItem(cacheKey);
  if (cached) return cached;

  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=ko|en&de=capstone@example.com`;
    const res = await fetch(url);
    const data = await res.json();

    if (data && data.responseData && data.responseData.translatedText) {
      const translated = data.responseData.translatedText;
      localStorage.setItem(cacheKey, translated);
      return translated;
    }
    return text;
  } catch (error) {
    console.error("Translation error:", error);
    return text;
  }
};

// AI 분석 텍스트 파싱 헬퍼 함수
const parseAiAnalysis = (text) => {
  if (!text || text === "AI 분석 중입니다..." || text === "AI being analyzed...") return null;

  const koreanSpicyMatch = text.match(/(?:한국인\s*맵기|Korean\s*Spicy).*?([0-5])/);
  const foreignSpicyMatch = text.match(/(?:외국인\s*맵기|Foreign\s*Spicy).*?([0-5])/);

  const allergyMatch = text.match(/(?:알레르기\s*위험도|Allergy\s*Risk)[:\s]*(?:\[)?\s*(안전|주의|위험|Safe|Caution|Danger)\s*(?:\])?(?:\s*\((.*?)\)|\s*(.*))?/);
  const ingredientMatch = text.match(/(?:포함된\s*주요\s*성분|Key\s*Ingredients)[:\]]\s*(.*?)(?:\n|$)/);

  const koreanLevel = koreanSpicyMatch ? parseInt(koreanSpicyMatch[1], 10) : 0;
  const foreignLevel = foreignSpicyMatch ? parseInt(foreignSpicyMatch[1], 10) : 0;

  let allergyStatus = allergyMatch ? allergyMatch[1].trim() : null;
  let allergyReason = allergyMatch ? (allergyMatch[2] || allergyMatch[3] || '').trim() : '';
  allergyReason = allergyReason.replace(/^[()]/, '').replace(/[()]$/, '').trim();

  const ingredientsText = ingredientMatch ? ingredientMatch[1].trim() : '';

  return { koreanLevel, foreignLevel, allergyStatus, allergyReason, ingredientsText };
};

// 💡 2. 리뷰 이미지 슬라이더 컴포넌트 (getFullImageUrl 정상 호출 가능)
function ReviewImageSlider({ images }) {
  const [currentIndex, setCurrentIndex] = useState(0);

  if (!images || images.length === 0) return null;

  const handleNext = (e) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev + 1) % images.length);
  };

  const handlePrev = (e) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const currentImgUrl = getFullImageUrl(images[currentIndex]);

  return (
    <div css={s.reviewImageWrapper}>
      {images.length > 1 && currentIndex > 0 && (
        <button type="button" css={s.prevBtn} onClick={handlePrev}>
          ‹
        </button>
      )}

      <img
        src={currentImgUrl}
        alt={`리뷰 사진 ${currentIndex + 1}`}
        css={s.reviewImg}
        onError={(e) => {
          e.target.style.display = 'none';
        }}
      />

      {images.length > 1 && currentIndex < images.length - 1 && (
        <button type="button" css={s.nextBtn} onClick={handleNext}>
          ›
        </button>
      )}

      {images.length > 1 && (
        <span css={s.imageBadge}>
          {currentIndex + 1} / {images.length}
        </span>
      )}
    </div>
  );
}

export function Right({
  isLoggedIn,
  setIsLoggedIn,
  selectedPlace,
  placeList = [],
  onMoveToMyLocation,
  onSelectPlace,
  onSearchKeyword,
  language,
  onLanguageChange
}) {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');

  // 💡 localStorage에서 언어 설정을 불러와 초기화 ('ko' | 'en')
  const [currentLang, setCurrentLang] = useState(() => {
    return normalizeLang(localStorage.getItem('appLanguage'));
  });

  useEffect(() => {
    const normalized = normalizeLang(language);
    if (language && normalized !== currentLang) {
      setCurrentLang(normalized);
      localStorage.setItem('appLanguage', normalized);
    }
  }, [language, currentLang]);

  // 언어 변경 시 localStorage 저장 + 전역 이벤트 + 부모 지도 언어 변경 콜백 호출
  const handleLanguageChange = (langCode) => {
    const normalized = normalizeLang(langCode);
    setCurrentLang(normalized);
    localStorage.setItem('appLanguage', normalized);
    window.dispatchEvent(new Event('languageChanged'));
    if (onLanguageChange) {
      onLanguageChange(normalized);
    }
  };

  const [topReviews, setTopReviews] = useState([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);

  // 💡 동적 데이터 번역 상태 관리
  const [translatedPlaceData, setTranslatedPlaceData] = useState(null);
  const [translatedReviews, setTranslatedReviews] = useState([]);
  const [translatedPlaceList, setTranslatedPlaceList] = useState([]);

  const [selectedReviewForComment, setSelectedReviewForComment] = useState(null);

  const [userAllergies, setUserAllergies] = useState(() => {
    return JSON.parse(localStorage.getItem('userAllergies') || '[]');
  });

  const token = localStorage.getItem('accessToken');
  const isUserLoggedIn = isLoggedIn || !!token;

  const userName = localStorage.getItem('userName') || '사용자';
  const currentUserEmail = (localStorage.getItem('userEmail') || '').trim().toLowerCase();

  const currentUserRole = localStorage.getItem('userRole') || '';
  const isAdmin = currentUserRole === 'ROLE_ADMIN' || currentUserRole === 'ADMIN';

  const rawProfile = localStorage.getItem('userProfile');
  const profileImageUrl =
    rawProfile && rawProfile !== 'null' && rawProfile !== 'undefined' && rawProfile.trim() !== ''
      ? (rawProfile.startsWith('http') ? rawProfile : `http://localhost:8080${rawProfile}`)
      : defaultProfileImg;

  // 1️⃣ 베스트 리뷰 목록 조회 함수
  const fetchTopReviews = async (isPolling = false) => {
    if (!selectedPlace) {
      setTopReviews([]);
      return;
    }

    try {
      if (!isPolling) setIsLoadingReviews(true);
      const restaurantId = selectedPlace.id;
      const response = await api.get('/api/reviews/top3', {
        params: { restaurantId }
      });

      const fetchedReviews = response.data || [];

      setTopReviews((prevReviews) => {
        return fetchedReviews.map((newRev) => {
          const oldRev = prevReviews.find((p) => p.reviewId === newRev.reviewId);
          const backendIsLiked = newRev.isLiked !== undefined ? newRev.isLiked : newRev.liked;

          return {
            ...newRev,
            isLiked: backendIsLiked !== undefined ? backendIsLiked : (oldRev ? oldRev.isLiked : false),
            likeCount: newRev.likeCount !== undefined ? newRev.likeCount : (oldRev ? oldRev.likeCount : 0)
          };
        });
      });
    } catch (error) {
      console.error('상위 리뷰 목록 조회 실패:', error);
      if (!isPolling) setTopReviews([]);
    } finally {
      if (!isPolling) setIsLoadingReviews(false);
    }
  };

  useEffect(() => {
    setSelectedReviewForComment(null);
    fetchTopReviews();
  }, [selectedPlace]);

  // 💡 선택된 식당 정보 및 리뷰 영문 번역 처리
  useEffect(() => {
    let isMounted = true;

    const translateSelectedAndReviews = async () => {
      if (currentLang === 'ko') {
        setTranslatedPlaceData(selectedPlace);
        setTranslatedReviews(topReviews);
        return;
      }

      if (selectedPlace) {
        const [tName, tAddress, tCategory] = await Promise.all([
          translateText(selectedPlace.name, 'en'),
          translateText(selectedPlace.address, 'en'),
          translateText(selectedPlace.category, 'en')
        ]);
        if (isMounted) {
          setTranslatedPlaceData({
            ...selectedPlace,
            name: tName,
            address: tAddress,
            category: tCategory
          });
        }
      } else {
        setTranslatedPlaceData(null);
      }

      if (topReviews.length > 0) {
        const translatedRevList = await Promise.all(
          topReviews.map(async (rev) => {
            const [tContent, tRestName, tCategory, tIngredients] = await Promise.all([
              translateText(rev.content, 'en'),
              translateText(rev.restaurantName || selectedPlace?.name, 'en'),
              translateText(rev.restaurantCategory || selectedPlace?.category, 'en'),
              rev.aiAnalysis ? translateText(rev.aiAnalysis, 'en') : Promise.resolve(rev.aiAnalysis)
            ]);
            return {
              ...rev,
              content: tContent,
              restaurantName: tRestName,
              restaurantCategory: tCategory,
              translatedAiAnalysis: tIngredients
            };
          })
        );
        if (isMounted) {
          setTranslatedReviews(translatedRevList);
        }
      } else {
        setTranslatedReviews([]);
      }
    };

    translateSelectedAndReviews();

    return () => {
      isMounted = false;
    };
  }, [currentLang, selectedPlace, topReviews]);

  // 💡 하단 주변 맛집 리스트 영문 번역 처리
  useEffect(() => {
    let isMounted = true;
    const rawList = Array.isArray(placeList) ? placeList : (placeList?.placeList || []);

    const translateNearbyPlaces = async () => {
      if (currentLang === 'ko' || rawList.length === 0) {
        setTranslatedPlaceList(rawList);
        return;
      }

      const translated = await Promise.all(
        rawList.map(async (place) => {
          const [tName, tCategory] = await Promise.all([
            translateText(place.name, 'en'),
            translateText(place.category, 'en')
          ]);
          return {
            ...place,
            displayName: tName,
            displayCategory: tCategory
          };
        })
      );

      if (isMounted) {
        setTranslatedPlaceList(translated);
      }
    };

    translateNearbyPlaces();

    return () => {
      isMounted = false;
    };
  }, [currentLang, placeList]);

  useEffect(() => {
    const handleProfileUpdate = () => {
      const updatedAllergies = JSON.parse(localStorage.getItem('userAllergies') || '[]');
      setUserAllergies(updatedAllergies);
      fetchTopReviews(true);
    };

    window.addEventListener('userProfileUpdated', handleProfileUpdate);
    return () => {
      window.removeEventListener('userProfileUpdated', handleProfileUpdate);
    };
  }, [selectedPlace]);

  useEffect(() => {
    const hasAnalyzingReview = topReviews.some(
      (review) => review.aiAnalysis === "AI 분석 중입니다..."
    );

    if (!hasAnalyzingReview) return;

    const intervalId = setInterval(() => {
      fetchTopReviews(true);
    }, 3000);

    return () => clearInterval(intervalId);
  }, [topReviews, selectedPlace]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (!searchTerm.trim()) {
      alert(currentLang === 'en' ? 'Please enter a search keyword.' : '검색어를 입력해 주세요.');
      return;
    }
    if (onSearchKeyword) {
      onSearchKeyword(searchTerm);
    }
  };

  const handleLogout = (e) => {
    e.stopPropagation();
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('userName');
    localStorage.removeItem('userId');
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userProfile');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userAllergies');

    if (setIsLoggedIn) setIsLoggedIn(false);

    alert(currentLang === 'en' ? 'Logged out successfully.' : '로그아웃되었습니다.');
    navigate('/');
  };

  const handleGoToReviewWrite = () => {
    if (!isUserLoggedIn) {
      alert(currentLang === 'en' ? 'Please log in first to write a review.' : '리뷰 작성을 위해 먼저 로그인해 주세요.');
      navigate('/login');
      return;
    }

    if (!selectedPlace) return;

    navigate('/review/write', {
      state: {
        place: selectedPlace
      }
    });
  };

  const handleEditReview = (review) => {
    const originalReview = topReviews.find((r) => r.reviewId === review.reviewId) || review;
    navigate('/review/write', {
      state: {
        place: selectedPlace,
        review: originalReview,
        isEdit: true
      }
    });
  };

  const handleDeleteReview = async (reviewId) => {
    const confirmMsg = currentLang === 'en' ? 'Are you sure you want to delete this review?' : '정말 이 리뷰를 삭제하시겠습니까?';
    if (!window.confirm(confirmMsg)) return;

    try {
      await api.delete(`/api/reviews/${reviewId}`);
      alert(currentLang === 'en' ? 'Review deleted.' : '리뷰가 삭제되었습니다.');
      setTopReviews((prev) => prev.filter((item) => item.reviewId !== reviewId));
    } catch (error) {
      console.error('리뷰 삭제 실패:', error);
      alert(currentLang === 'en' ? 'Error deleting review.' : '리뷰 삭제 중 오류가 발생했습니다.');
    }
  };

  const handleToggleLike = async (review) => {
    if (!isUserLoggedIn) {
      alert(currentLang === 'en' ? 'Login is required for likes.' : '좋아요 기능은 로그인 후 이용할 수 있습니다.');
      navigate('/login');
      return;
    }

    const reviewEmail = (review.email || '').trim().toLowerCase();
    const isMyReview = currentUserEmail !== '' && reviewEmail === currentUserEmail;

    if (isMyReview) {
      alert(currentLang === 'en' ? 'You cannot like your own review.' : '자신이 작성한 리뷰에는 좋아요를 누를 수 없습니다.');
      return;
    }

    try {
      const response = await api.post(`/api/reviews/${review.reviewId}/like`);

      setTopReviews((prevReviews) =>
        prevReviews.map((item) =>
          item.reviewId === review.reviewId
            ? {
                ...item,
                likeCount: response.data.likeCount,
                isLiked: response.data.isLiked
              }
            : item
        )
      );
    } catch (error) {
      console.error('좋아요 처리 실패:', error);
      if (error.response && error.response.data) {
        alert(error.response.data);
      } else {
        alert(currentLang === 'en' ? 'Error processing like.' : '좋아요 처리 중 오류가 발생했습니다.');
      }
    }
  };

  const handleOpenComment = (review) => {
    setSelectedReviewForComment(review);
  };

  const handleCloseComment = () => {
    setSelectedReviewForComment(null);
  };

  const placeInfoToDisplay = currentLang === 'ko' ? selectedPlace : (translatedPlaceData || selectedPlace);
  const reviewsToDisplay = currentLang === 'ko' ? topReviews : (translatedReviews.length > 0 ? translatedReviews : topReviews);
  const nearbyPlacesToDisplay = currentLang === 'ko'
    ? (Array.isArray(placeList) ? placeList : (placeList?.placeList || []))
    : translatedPlaceList;

  return (
    <RightLayout>
      <div css={s.container}>
        {/* 💡 상단 브랜드 로고(AllergyFoodMap) + 다국어 선택 버튼 바 (KO / EN) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '12px'
          }}
        >
          <div
            onClick={() => {
              setSelectedReviewForComment(null);
              if (onMoveToMyLocation) onMoveToMyLocation();
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              userSelect: 'none'
            }}
            title="AllergyFoodMap"
          >
            <span style={{ fontSize: '16px', lineHeight: 1 }}>🥗</span>
            <span
              style={{
                fontSize: '15px',
                fontWeight: '800',
                letterSpacing: '-0.3px',
                color: '#ff6b35'
              }}
            >
              AllergyFoodMap
            </span>
          </div>

          <div style={{ display: 'flex', gap: '6px' }}>
            {[
              { code: 'ko', label: '🇰🇷 KO' },
              { code: 'en', label: '🇺🇸 EN' }
            ].map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleLanguageChange(lang.code)}
                style={{
                  padding: '4px 10px',
                  fontSize: '12px',
                  borderRadius: '6px',
                  border: currentLang === lang.code ? '1px solid #ff6b35' : '1px solid #e0e0e0',
                  background: currentLang === lang.code ? '#ff6b35' : '#ffffff',
                  color: currentLang === lang.code ? '#ffffff' : '#555555',
                  cursor: 'pointer',
                  fontWeight: '600',
                  transition: 'all 0.15s ease'
                }}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        <form css={s.searchBar} onSubmit={handleSearch}>
          <input
            type="text"
            placeholder={
              currentLang === 'en' ? 'Search restaurants or food...' : '맛집 또는 음식 검색...'
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </form>

        <div css={s.authProfileSection}>
          {isUserLoggedIn ? (
            <div css={s.profileCard} onClick={() => navigate('/myprofile')}>
              <div css={s.userInfo}>
                <img
                  src={profileImageUrl}
                  alt="프로필"
                  css={s.profileImg}
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = defaultProfileImg;
                  }}
                />
                <div css={s.userText}>
                  <h4>{userName}{currentLang === 'en' ? '' : '님'}</h4>
                  <span>
                    {currentLang === 'en' ? 'View My Profile >' : '마이페이지 보기 >'}
                  </span>
                </div>
              </div>
              <button type="button" css={s.logoutBtn} onClick={handleLogout}>
                {currentLang === 'en' ? 'Logout' : '로그아웃'}
              </button>
            </div>
          ) : (
            <div css={s.authButtons}>
              <button type="button" onClick={() => navigate('/login')}>
                {currentLang === 'en' ? 'Login' : '로그인'}
              </button>
              <button type="button" onClick={() => navigate('/join')}>
                {currentLang === 'en' ? 'Sign Up' : '회원가입'}
              </button>
            </div>
          )}
        </div>

        <button type="button" css={s.myLocationBtn} onClick={onMoveToMyLocation}>
          📍 {currentLang === 'en' ? 'Move to My Location' : '내 현재 위치로 이동'}
        </button>

        <hr css={s.divider} />

        <div css={s.contentSection}>
          {selectedReviewForComment ? (
            <div css={s.selectedDetailCard}>
              <button
                type="button"
                onClick={handleCloseComment}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#666',
                  cursor: 'pointer',
                  marginBottom: '12px',
                  fontSize: '14px',
                  padding: 0
                }}
              >
                {currentLang === 'en' ? '← Back to Best Reviews' : '← 베스트 리뷰 목록으로 돌아가기'}
              </button>

              <ReviewComment
                review={selectedReviewForComment}
                isOpen={!!selectedReviewForComment}
                onClose={handleCloseComment}
                isUserLoggedIn={isUserLoggedIn}
                isLoggedIn={isUserLoggedIn}
                currentUserEmail={currentUserEmail}
                isAdmin={isAdmin}
              />
            </div>
          ) : placeInfoToDisplay ? (
            <div css={s.selectedDetailCard}>
              <h3>{placeInfoToDisplay.name}</h3>
              <p>📍 {currentLang === 'en' ? 'Distance' : '거리'}: {placeInfoToDisplay.distance}</p>
              <p>📞 {currentLang === 'en' ? 'Phone' : '전화번호'}: {placeInfoToDisplay.phone || (currentLang === 'en' ? 'No info' : '정보 없음')}</p>
              <p>🏠 {currentLang === 'en' ? 'Address' : '주소'}: {placeInfoToDisplay.address}</p>

              <div css={s.topReviewsBox}>
                <h4 css={s.topReviewsTitle}>
                  ⭐ {currentLang === 'en' ? 'Top 3 Best Reviews' : '베스트 리뷰 Top 3'}
                </h4>
                {isLoadingReviews ? (
                  <p css={s.infoText}>
                    {currentLang === 'en' ? 'Loading reviews...' : '리뷰를 가져오는 중...'}
                  </p>
                ) : reviewsToDisplay.length > 0 ? (
                  <div css={s.reviewList}>
                    {reviewsToDisplay.map((review) => {
                      let imageList = [];
                      if (Array.isArray(review.imageUrls)) {
                        imageList = review.imageUrls.map((img) => (typeof img === 'string' ? img : img.imageUrl));
                      } else if (Array.isArray(review.images)) {
                        imageList = review.images.map((img) => (typeof img === 'string' ? img : img.imageUrl));
                      } else if (review.imageUrl) {
                        imageList = review.imageUrl.split(',').map((url) => url.trim()).filter(Boolean);
                      }

                      const reviewEmail = (review.email || '').trim().toLowerCase();
                      const isMyReview =
                        isUserLoggedIn &&
                        currentUserEmail !== '' &&
                        reviewEmail === currentUserEmail;

                      const canDeleteReview = isUserLoggedIn && (isMyReview || isAdmin);
                      const categoryName = review.restaurantCategory || placeInfoToDisplay?.category;

                      return (
                        <div key={review.reviewId} css={s.reviewItem}>
                          <div css={s.reviewHeader}>
                            <span css={s.reviewAuthor}>{review.email}</span>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button
                                type="button"
                                css={s.likeButton ? s.likeButton(review.isLiked) : undefined}
                                onClick={() => handleToggleLike(review)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  cursor: 'pointer',
                                  fontSize: '13px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  color: review.isLiked ? '#ff4757' : '#666',
                                  fontWeight: '600',
                                  padding: '4px 6px',
                                  borderRadius: '6px',
                                  transition: 'background 0.2s'
                                }}
                              >
                                {review.isLiked ? '❤️' : '🤍'} <span>{review.likeCount || 0}</span>
                              </button>

                              <span css={s.reviewRating}>★ {review.rating}</span>
                            </div>

                            {(isMyReview || canDeleteReview) && (
                              <div css={s.myReviewActionBtns}>
                                {isMyReview && (
                                  <button
                                    type="button"
                                    css={s.editBtn}
                                    onClick={() => handleEditReview(review)}
                                  >
                                    {currentLang === 'en' ? 'Edit' : '수정'}
                                  </button>
                                )}
                                {canDeleteReview && (
                                  <button
                                    type="button"
                                    css={s.deleteBtn}
                                    onClick={() => handleDeleteReview(review.reviewId)}
                                  >
                                    {currentLang === 'en' ? 'Delete' : '삭제'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: '4px 0 8px 0' }}>
                            <strong style={{ fontSize: '13px', color: '#333' }}>
                              {review.restaurantName || placeInfoToDisplay?.name}
                            </strong>
                            {categoryName && (
                              <span css={s.categoryTag}>
                                {categoryName}
                              </span>
                            )}
                          </div>

                          <p css={s.reviewContent}>{review.content}</p>

                          <ReviewImageSlider images={imageList} />

                          {review.aiAnalysis && (
                            <div css={s.aiAnalysisBox}>
                              <div css={s.aiAnalysisTitle}>
                                <span>
                                  {currentLang === 'en' ? '🤖 AI Food & Allergy Analysis' : '🤖 AI 음식 및 알레르기 분석'}
                                </span>
                              </div>

                              {review.aiAnalysis === "AI 분석 중입니다..." ? (
                                <div css={s.aiAnalysisText}>
                                  {currentLang === 'en' ? 'AI analysis in progress...' : 'AI 분석 중입니다...'}
                                </div>
                              ) : (
                                (() => {
                                  const parsed = parseAiAnalysis(review.aiAnalysis);

                                  if (!parsed) {
                                    return (
                                      <div css={s.aiAnalysisText}>
                                        {currentLang === 'ko' ? review.aiAnalysis : (review.translatedAiAnalysis || review.aiAnalysis)}
                                      </div>
                                    );
                                  }

                                  let allergyColor = '#5cb85c';
                                  let allergyBadgeText =
                                    currentLang === 'en' ? '🟢 Safe (No Allergen)' : '🟢 안전 (포함 성분 없음)';

                                  if (isUserLoggedIn) {
                                    const matchedAllergy = userAllergies.find((allergy) => {
                                      const target = allergy.toLowerCase();
                                      const ingredientsStr = typeof parsed?.ingredientsText === 'string' ? parsed.ingredientsText : '';
                                      const aiAnalysisStr = typeof review.aiAnalysis === 'string' ? review.aiAnalysis : '';
                                      const contentStr = typeof review.content === 'string' ? review.content : '';

                                      return (
                                        ingredientsStr.toLowerCase().includes(target) ||
                                        aiAnalysisStr.toLowerCase().includes(target) ||
                                        contentStr.toLowerCase().includes(target)
                                      );
                                    });

                                    if (matchedAllergy) {
                                      allergyColor = '#d9534f';
                                      allergyBadgeText =
                                        currentLang === 'en' ? `🔴 Danger (Contains ${matchedAllergy})` : `🔴 위험 (${matchedAllergy} 포함)`;
                                    }
                                  } else {
                                    allergyBadgeText =
                                      currentLang === 'en' ? '🔒 Login to check custom allergy' : '🔒 로그인 후 맞춤 알레르기 확인';
                                    allergyColor = '#888888';
                                  }

                                  return (
                                    <div css={s.aiAnalysisContent}>
                                      <div css={s.spicyRow}>
                                        <span css={s.spicyLabel}>
                                          {currentLang === 'en' ? '🇰🇷 Korean Spicy:' : '🇰🇷 한국인 맵기:'}
                                        </span>
                                        <span>
                                          {parsed.koreanLevel > 0
                                            ? '🌶️'.repeat(parsed.koreanLevel)
                                            : (currentLang === 'en' ? '💚 Mild' : '💚 순한맛')}
                                        </span>
                                        <span css={s.spicyLevelText}>
                                          ({parsed.koreanLevel}/{currentLang === 'en' ? '5 lv' : '5단계'})
                                        </span>
                                      </div>

                                      <div css={s.spicyRow}>
                                        <span css={s.spicyLabel}>
                                          {currentLang === 'en' ? '🌏 Foreign Spicy:' : '🌏 외국인 맵기:'}
                                        </span>
                                        <span>
                                          {parsed.foreignLevel > 0
                                            ? '🌶️'.repeat(parsed.foreignLevel)
                                            : (currentLang === 'en' ? '💚 Mild' : '💚 순한맛')}
                                        </span>
                                        <span css={s.spicyLevelText}>
                                          ({parsed.foreignLevel}/{currentLang === 'en' ? '5 lv' : '5단계'})
                                        </span>
                                      </div>

                                      <div css={s.allergyRow}>
                                        <span css={s.spicyLabel}>
                                          {currentLang === 'en' ? '🛡️ Custom Allergy:' : '🛡️ 맞춤 알레르기:'}
                                        </span>
                                        <span css={s.allergyBadge(allergyColor)}>
                                          {allergyBadgeText}
                                        </span>
                                        {parsed.ingredientsText && (
                                          <span css={s.allergyReasonText}>
                                            💡 {currentLang === 'en' ? 'Key ingredients:' : '주요 성분:'} {parsed.ingredientsText}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })()
                              )}
                            </div>
                          )}

                          <div style={{ marginTop: '10px', textAlign: 'right' }}>
                            <button
                              type="button"
                              onClick={() => handleOpenComment(review)}
                              style={{
                                background: '#ffffff',
                                border: '1px solid #ffdcd0',
                                borderRadius: '8px',
                                padding: '6px 12px',
                                fontSize: '12px',
                                color: '#ff6b35',
                                fontWeight: '600',
                                cursor: 'pointer',
                                boxShadow: '0 2px 4px rgba(255, 107, 53, 0.08)',
                                transition: 'all 0.2s ease'
                              }}
                            >
                              💬 {currentLang === 'en' ? 'Comments' : '댓글 보기 / 작성'} {review.commentCount ? `(${review.commentCount})` : ''}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p css={s.infoText}>
                    {currentLang === 'en' ? 'No reviews registered.' : '등록된 리뷰가 없습니다.'}
                  </p>
                )}
              </div>

              {isUserLoggedIn && (
                <button
                  type="button"
                  css={s.reviewWriteBtn}
                  onClick={handleGoToReviewWrite}
                >
                  ✏️ {currentLang === 'en' ? 'Write a Review' : '리뷰 작성하기'}
                </button>
              )}
            </div>
          ) : (
            <p css={s.infoText}>
              {currentLang === 'en'
                ? 'Click a restaurant marker on the map to see details.'
                : '지도의 맛집 마커를 클릭하여 상세 정보를 확인하세요.'}
            </p>
          )}
        </div>

        <div css={s.nearbySection}>
          <h4 css={s.sectionTitle}>
            {currentLang === 'en' ? 'Nearby Restaurants on Map' : '지도 화면 기준 주변 맛집'}
          </h4>
          <div css={s.placeList}>
            {nearbyPlacesToDisplay.length > 0 ? (
              nearbyPlacesToDisplay.map((place) => (
                <div
                  key={place.id}
                  css={s.placeCard}
                  onClick={() => onSelectPlace && onSelectPlace(place)}
                >
                  <div css={s.placeHeader}>
                    <span css={s.placeName}>{place.displayName || place.name}</span>
                  </div>
                  <div css={s.placeInfo}>
                    <span css={s.categoryTag}>{place.displayCategory || place.category}</span>
                    <span> {place.distance}</span>
                  </div>
                </div>
              ))
            ) : (
              <p css={s.infoText}>
                {currentLang === 'en' ? 'No restaurants found nearby.' : '주변에 검색된 맛집이 없습니다.'}
              </p>
            )}
          </div>
        </div>
      </div>
    </RightLayout>
  );
}

export default Right;