// src/context/LanguageContext.jsx
import React, { createContext, useContext, useState, useEffect } from 'react';

const LanguageContext = createContext();

// 💡 알레르기 항목 다국어 매핑 데이터 (KR / EN)
export const allergyTranslations = {
  en: {
    '난류(계란)': 'Egg', '우유': 'Milk', '메밀': 'Buckwheat', '땅콩': 'Peanut',
    '대두(콩)': 'Soybean', '밀': 'Wheat', '게': 'Crab', '새우': 'Shrimp',
    '돼지고기': 'Pork', '복숭아': 'Peach', '토마토': 'Tomato', '아황산류': 'Sulfites',
    '호두': 'Walnut', '닭고기': 'Chicken', '쇠고기': 'Beef', '오징어': 'Squid',
    '조개류': 'Shellfish', '잣': 'Pine nut'
  }
};

export const siteTexts = {
  kr: {
    goToMyPage: '마이페이지 보기 >',
    edit: '수정',
    delete: '삭제',
    distance: '거리',
    phone: '전화번호',
    address: '주소',
    topReviewsTitle: '⭐ 베스트 리뷰 Top 3',
    myLocation: '📍 내 현재 위치로 이동',
    writeReview: '✏️ 리뷰 작성하기',
    nearbyTitle: '지도 화면 기준 주변 맛집',
    commentsTitle: '댓글',
    writer: '작성자',
    commentPlaceholder: '댓글을 입력하세요...',
    commentSubmit: '등록',
    save: '저장하기',
    myPageTitle: '마이페이지',
    allergyInfo: '알레르기 정보',
    allergySub: '선택하신 알레르기 성분이 포함된 식당/메뉴에 경고 표시가 제공됩니다.',
    topLikedReviews: '❤️ 내가 작성한 인기 리뷰 (TOP 3)'
  },
  en: {
    goToMyPage: 'View My Page >',
    edit: 'Edit',
    delete: 'Delete',
    distance: 'Distance',
    phone: 'Phone',
    address: 'Address',
    topReviewsTitle: '⭐ Top 3 Best Reviews',
    myLocation: '📍 Move to My Location',
    writeReview: '✏️ Write a Review',
    nearbyTitle: 'Nearby Restaurants on Map',
    commentsTitle: 'Comments',
    writer: 'Writer',
    commentPlaceholder: 'Enter a comment...',
    commentSubmit: 'Submit',
    save: 'Save Changes',
    myPageTitle: 'My Page',
    allergyInfo: 'Allergy Information',
    allergySub: 'Warnings will be provided for restaurants/menus containing your selected allergies.',
    topLikedReviews: '❤️ My Top Liked Reviews (TOP 3)'
  }
};

// 💡 알레르기 이름을 언어에 맞게 변환해주는 헬퍼 함수
export const translateAllergy = (name, lang) => {
  if (lang !== 'en' || !allergyTranslations.en) return name;
  return allergyTranslations.en[name] || name;
};

export const LanguageProvider = ({ children }) => {
  const [globalLang, setGlobalLang] = useState(() => {
    const saved = localStorage.getItem('globalLang');
    return saved && siteTexts[saved] ? saved : 'kr';
  });

  useEffect(() => {
    localStorage.setItem('globalLang', globalLang);
  }, [globalLang]);

  const t = siteTexts[globalLang] || siteTexts.kr;

  return (
    <LanguageContext.Provider value={{ globalLang, setGlobalLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);