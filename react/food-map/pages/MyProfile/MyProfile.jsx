/** @jsxImportSource @emotion/react */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import * as s from './styles.js';
import api from '../../api/api';
import defaultProfileImg from '/profile/기본_프로필.png';
import { translateText } from '../../utils/translator.js';

const DEFAULT_ALLERGIES = [
  '난류(계란)', '우유', '메밀', '땅콩', '대두(콩)',
  '밀', '게', '새우', '돼지고기', '복숭아', '토마토',
  '아황산류', '호두', '닭고기', '쇠고기', '오징어', '조개류', '잣'
];

// 알레르기 항목 다국어 매핑 객체 (KR / EN)
const ALLERGY_TRANSLATIONS = {
  '난류(계란)': { en: 'Egg' },
  '우유': { en: 'Milk' },
  '메밀': { en: 'Buckwheat' },
  '땅콩': { en: 'Peanut' },
  '대두(콩)': { en: 'Soybean' },
  '밀': { en: 'Wheat' },
  '게': { en: 'Crab' },
  '새우': { en: 'Shrimp' },
  '돼지고기': { en: 'Pork' },
  '복숭아': { en: 'Peach' },
  '토마토': { en: 'Tomato' },
  '아황산류': { en: 'Sulfites' },
  '호두': { en: 'Walnut' },
  '닭고기': { en: 'Chicken' },
  '쇠고기': { en: 'Beef' },
  '오징어': { en: 'Squid' },
  '조개류': { en: 'Shellfish' },
  '잣': { en: 'Pine Nut' }
};

const MyProfile = () => {
  const navigate = useNavigate();

  const rawLang = localStorage.getItem('appLanguage');
  const currentLang = rawLang === 'en' ? 'en' : 'ko';
  const savedName = localStorage.getItem('userName') || '';
  const savedProfile = localStorage.getItem('userProfile');

  const getFullImageUrl = (url) => {
    if (!url || url === 'undefined' || url === 'null') return defaultProfileImg;
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:')) return url;

    const base = api.defaults.baseURL && api.defaults.baseURL.startsWith('http')
      ? api.defaults.baseURL.replace(/\/api$/, '')
      : 'http://localhost:8080';
    return `${base}${url}`;
  };

  const [nickname, setNickname] = useState(savedName);
  const [profileImg, setProfileImg] = useState(getFullImageUrl(savedProfile));
  const [imgFile, setImgFile] = useState(null);

  const [selectedAllergies, setSelectedAllergies] = useState([]);
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const [customInput, setCustomInput] = useState('');

  // 💡 커스텀 입력 알레르기들의 실시간 번역된 텍스트를 담을 상태
  const [translatedCustomAllergies, setTranslatedCustomAllergies] = useState({});

  // 내가 작성한 좋아요 상위 3개 리뷰 상태 및 번역 상태
  const [topReviews, setTopReviews] = useState([]);
  const [translatedTopReviews, setTranslatedTopReviews] = useState([]);

  // 💡 알레르기 명칭 변환 함수 (기본 매핑 + 커스텀 번역 결과 적용)
  const formatAllergyName = (name) => {
    if (currentLang === 'ko') return name;

    if (ALLERGY_TRANSLATIONS[name]?.en) {
      return ALLERGY_TRANSLATIONS[name].en;
    }

    return translatedCustomAllergies[name] || name;
  };

  // 💡 커스텀 알레르기 항목들을 실시간으로 번역하는 효과(Effect)
  useEffect(() => {
    const translateCustomAllergies = async () => {
      if (currentLang === 'ko') {
        setTranslatedCustomAllergies({});
        return;
      }

      const newTranslations = {};
      for (const item of selectedAllergies) {
        if (!DEFAULT_ALLERGIES.includes(item.allergyName)) {
          try {
            const translated = await translateText(item.allergyName, 'en');
            newTranslations[item.allergyName] = translated;
          } catch (err) {
            console.error('커스텀 알레르기 번역 실패:', err);
            newTranslations[item.allergyName] = item.allergyName;
          }
        }
      }
      setTranslatedCustomAllergies(newTranslations);
    };

    translateCustomAllergies();
  }, [selectedAllergies, currentLang]);

  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const response = await api.get('/api/users/me');
        const data = response.data;

        const currentName = data.name || data.nickname;
        if (currentName) {
          setNickname(currentName);
          localStorage.setItem('userName', currentName);
        }
        if (data.profile) {
          setProfileImg(getFullImageUrl(data.profile));
          localStorage.setItem('userProfile', data.profile);
        } else {
          setProfileImg(defaultProfileImg);
        }

        if (data.allergies && Array.isArray(data.allergies)) {
          const formattedAllergies = data.allergies.map(item => {
            if (typeof item === 'object' && item !== null) {
              return {
                userAllergyId: item.userAllergyId || null,
                allergyName: item.allergyName,
                isCustom: item.isCustom ?? !DEFAULT_ALLERGIES.includes(item.allergyName)
              };
            }
            return {
              userAllergyId: null,
              allergyName: item,
              isCustom: !DEFAULT_ALLERGIES.includes(item)
            };
          }).filter(item => item.allergyName);

          setSelectedAllergies(formattedAllergies);

          const initialAllergyNames = formattedAllergies.map(a => a.allergyName);
          localStorage.setItem('userAllergies', JSON.stringify(initialAllergyNames));
        }
      } catch (error) {
        console.error('내 정보 조회 실패:', error);
      }
    };

    const fetchTopReviews = async () => {
      try {
        const response = await api.get('/api/mypage/top-reviews');
        setTopReviews(response.data || []);
      } catch (error) {
        console.error('인기 리뷰 조회 실패:', error);
      }
    };

    fetchUserData();
    fetchTopReviews();
  }, []);

  // 인기 리뷰 다국어 실시간 번역 처리
  useEffect(() => {
    const translateReviews = async () => {
      if (!topReviews.length || currentLang === 'ko') {
        setTranslatedTopReviews(topReviews);
        return;
      }

      const result = await Promise.all(
        topReviews.map(async (rev) => ({
          ...rev,
          restaurantName: await translateText(rev.restaurantName, 'en'),
          content: await translateText(rev.content, 'en')
        }))
      );
      setTranslatedTopReviews(result);
    };

    translateReviews();
  }, [topReviews, currentLang]);

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImgFile(file);
      setProfileImg(URL.createObjectURL(file));
    }
  };

  const toggleAllergy = (name) => {
    const exists = selectedAllergies.some(a => a.allergyName === name);
    if (exists) {
      setSelectedAllergies(prev => prev.filter(a => a.allergyName !== name));
    } else {
      setSelectedAllergies(prev => [
        ...prev,
        { userAllergyId: null, allergyName: name, isCustom: false }
      ]);
    }
  };

  const handleAddCustomAllergy = () => {
    const trimmed = customInput.trim();
    if (!trimmed) return;

    const exists = selectedAllergies.some(a => a.allergyName === trimmed);
    if (!exists) {
      setSelectedAllergies(prev => [
        ...prev,
        { userAllergyId: null, allergyName: trimmed, isCustom: true }
      ]);
      setCustomInput('');
    }
  };

  const handleRemoveAllergy = (targetName) => {
    setSelectedAllergies(prev => prev.filter(a => a.allergyName !== targetName));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const formData = new FormData();
    formData.append('name', nickname);

    if (imgFile) {
      formData.append('profileImage', imgFile);
    }

    formData.append('allergies', JSON.stringify(selectedAllergies));

    try {
      const response = await api.put('/api/users/me', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const updatedUser = response.data;

      if (updatedUser.name) localStorage.setItem('userName', updatedUser.name);
      if (updatedUser.profile) localStorage.setItem('userProfile', updatedUser.profile);

      let allergyNames = [];
      if (updatedUser && updatedUser.allergies && Array.isArray(updatedUser.allergies)) {
        allergyNames = updatedUser.allergies.map(item =>
          typeof item === 'object' && item !== null ? item.allergyName : item
        ).filter(Boolean);
      } else {
        allergyNames = selectedAllergies.map(item => item.allergyName).filter(Boolean);
      }

      localStorage.setItem('userAllergies', JSON.stringify(allergyNames));
      window.dispatchEvent(new Event('userProfileUpdated'));

      const successMsg =
        currentLang === 'en'
          ? 'Profile successfully updated.'
          : '프로필이 성공적으로 수정되었습니다.';
      alert(successMsg);
      navigate(-1);
    } catch (error) {
      console.error('수정 실패:', error);
      const errorMsg =
        currentLang === 'en'
          ? 'Error updating profile.'
          : '프로필 수정 중 오류가 발생했습니다.';
      alert(errorMsg);
    }
  };

  const reviewsToDisplay = currentLang === 'ko' ? topReviews : (translatedTopReviews.length > 0 ? translatedTopReviews : topReviews);

  return (
    <div css={s.container}>
      {/* 뒤로 가기 버튼 헤더 */}
      <div css={s.header}>
        <button type="button" css={s.backButton} onClick={() => navigate(-1)} aria-label="뒤로 가기">
          ←
        </button>
        <h2 css={s.title}>
          {currentLang === 'en' ? 'Profile & Allergy Settings' : '프로필 및 알레르기 설정'}
        </h2>
      </div>

      <form css={s.form} onSubmit={handleSubmit}>
        {/* 프로필 이미지 */}
        <div css={s.authProfileSection}>
          <div css={s.imageWrapper}>
            <img
              css={s.avatar}
              src={profileImg}
              alt="프로필 이미지"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = defaultProfileImg;
              }}
            />
            <label css={s.uploadLabel} htmlFor="profile-upload">
              {currentLang === 'en' ? 'Edit' : '변경'}
            </label>
            <input
              css={s.hiddenFileInput}
              id="profile-upload"
              type="file"
              accept="image/*"
              onChange={handleImageChange}
            />
          </div>
        </div>

        {/* 닉네임 */}
        <div css={s.inputGroup}>
          <label css={s.label}>
            {currentLang === 'en' ? 'Nickname' : '닉네임'}
          </label>
          <input
            css={s.input}
            type="text"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder={
              currentLang === 'en' ? 'Enter your nickname' : '닉네임을 입력하세요'
            }
            required
          />
        </div>

        {/* 알레르기 설정 */}
        <div css={s.allergySection}>
          <label css={s.label}>
            {currentLang === 'en' ? 'Allergy Information' : '알레르기 정보'}
          </label>
          <p css={s.subText}>
            {currentLang === 'en'
              ? 'Warning notices will be provided for restaurants/menus containing your selected allergens.'
              : '선택하신 알레르기 성분이 포함된 식당/메뉴에 경고 표시가 제공됩니다.'}
          </p>

          <div css={s.selectedBadgeWrapper}>
            {selectedAllergies.map(item => (
              <span key={item.allergyName} css={s.badge}>
                {formatAllergyName(item.allergyName)}
                <button
                  type="button"
                  css={s.removeBtn}
                  onClick={() => handleRemoveAllergy(item.allergyName)}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>

          <div css={s.chipGroup}>
            {DEFAULT_ALLERGIES.map(item => {
              const isSelected = selectedAllergies.some(a => a.allergyName === item);
              return (
                <button
                  key={item}
                  type="button"
                  css={s.chip(isSelected)}
                  onClick={() => toggleAllergy(item)}
                >
                  {formatAllergyName(item)}
                </button>
              );
            })}
            <button
              type="button"
              css={s.chip(isCustomOpen)}
              onClick={() => setIsCustomOpen(!isCustomOpen)}
            >
              {currentLang === 'en' ? '+ Custom Input' : '+ 기타 (직접 입력)'}
            </button>
          </div>

          {isCustomOpen && (
            <div css={s.customInputGroup}>
              <input
                css={s.input}
                type="text"
                placeholder={
                  currentLang === 'en'
                    ? 'Enter custom allergy (e.g., fruit, seafood)'
                    : '기타 알레르기명 입력 (예: 과일, 젓갈)'
                }
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomAllergy();
                  }
                }}
              />
              <button type="button" css={s.addButton} onClick={handleAddCustomAllergy}>
                {currentLang === 'en' ? 'Add' : '추가'}
              </button>
            </div>
          )}
        </div>

        {/* 내가 작성한 리뷰 중 좋아요 상위 3개 섹션 */}
        <div css={s.allergySection} style={{ marginTop: '30px' }}>
          <label css={s.label}>
            {currentLang === 'en' ? '❤️ My Popular Reviews (TOP 3)' : '❤️ 내가 작성한 인기 리뷰 (TOP 3)'}
          </label>
          <p css={s.subText}>
            {currentLang === 'en'
              ? 'These are my reviews with the most likes.'
              : '가장 많은 좋아요를 받은 나의 리뷰입니다.'}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '10px' }}>
            {reviewsToDisplay.length === 0 ? (
              <p style={{ color: '#888', fontSize: '14px', textAlign: 'center', padding: '20px 0' }}>
                {currentLang === 'en'
                  ? 'No reviews written or no likes received.'
                  : '작성한 리뷰가 없거나 받은 좋아요가 없습니다.'}
              </p>
            ) : (
              reviewsToDisplay.map((review) => (
                <div
                  key={review.reviewId}
                  style={{
                    padding: '14px',
                    border: '1px solid #e1e1e1',
                    borderRadius: '8px',
                    backgroundColor: '#fafafa',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 'bold', fontSize: '15px', color: '#333' }}>
                      📍 {review.restaurantName}
                    </span>
                    <span style={{ fontSize: '13px', color: '#ff4b4b', fontWeight: '600' }}>
                      ❤️ {review.likeCount}
                    </span>
                  </div>

                  <p style={{ fontSize: '14px', color: '#555', margin: '2px 0', lineHeight: '1.4' }}>
                    {review.content}
                  </p>

                  {/* 리뷰 이미지 썸네일 영역 */}
                  {(() => {
                    const rawImages = review.imageUrls || review.images || [];
                    const validImages = rawImages.map(img => (typeof img === 'string' ? img : img.imageUrl))
                      .filter(url => {
                        if (!url) return false;
                        if (url.includes('기본_프로필') || url.includes('default') || url.includes('profile')) return false;
                        return true;
                      });

                    if (validImages.length === 0) return null;

                    return (
                      <div style={{ display: 'flex', gap: '8px', marginTop: '8px', overflowX: 'auto' }}>
                        {validImages.map((imgUrl, idx) => {
                          const fixedImageUrl = getFullImageUrl(imgUrl);

                          return (
                            <img
                              key={idx}
                              src={fixedImageUrl}
                              alt="리뷰 이미지"
                              onError={(e) => {
                                e.target.style.display = 'none';
                              }}
                              style={{
                                width: '70px',
                                height: '70px',
                                objectFit: 'cover',
                                borderRadius: '8px',
                                border: '1px solid #e1e1e1'
                              }}
                            />
                          );
                        })}
                      </div>
                    );
                  })()}

                  <span style={{ fontSize: '11px', color: '#999', textAlign: 'right' }}>
                    {review.createdAt ? review.createdAt.replace('T', ' ').substring(0, 16) : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
        <button type="submit" css={s.submitButton}>
          {currentLang === 'en' ? 'Save' : '저장하기'}
        </button>
      </form>
    </div>
  );
};

export default MyProfile;