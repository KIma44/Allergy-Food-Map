/** @jsxImportSource @emotion/react */
import React, { useState, useEffect, useRef } from 'react';
import * as s from './styles.js';
import MainLayout from '../../Layout/MainLayout/MainLayout.jsx';
import Right from '../Right/Right.jsx';
import { getDistanceInKm } from '../../utils/distance.js';

const NAVER_CLIENT_ID = '24xysfyrhq';
const DEFAULT_LOCATION = { lat: 35.4072, lng: 129.1558 };

const normalizeLang = (lang) => (lang === 'en' ? 'en' : 'ko');

export function Main() {
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [mapInstance, setMapInstance] = useState(null);
  const [placeList, setPlaceList] = useState([]);
  const [mapLang, setMapLang] = useState(() =>
    normalizeLang(localStorage.getItem('appLanguage'))
  );

  // 지도 부모 컨테이너 크기 변화 감지용 Ref
  const mapWrapperRef = useRef(null);

  // 기본 사용자 위치 (양산/경남 지역 기본값)
  const [userLocation, setUserLocation] = useState(DEFAULT_LOCATION);

  const markersRef = useRef([]); // 음식점 마커들
  const userMarkerRef = useRef(null); // 내 위치 마커
  const userLocationRef = useRef(userLocation);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    userLocationRef.current = userLocation;
  }, [userLocation]);

  useEffect(() => {
    mapInstanceRef.current = mapInstance;
  }, [mapInstance]);

  // 실제 GPS 현재 좌표를 가져오는 헬퍼 함수
  const fetchCurrentPosition = () =>
    new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(userLocationRef.current || DEFAULT_LOCATION);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
        },
        (error) => {
          console.warn('GPS 위치 조회 실패, 기존/기본 좌표 사용:', error);
          resolve(userLocationRef.current || DEFAULT_LOCATION);
        },
        {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 0,
        }
      );
    });

  // 사이드바 당기기 등 크기 변경 시 네이버 지도를 자동으로 맞추는 ResizeObserver
  useEffect(() => {
    if (!mapInstance || !mapWrapperRef.current || !window.naver) return;

    const resizeObserver = new ResizeObserver(() => {
      const center = mapInstance.getCenter();
      window.naver.maps.Event.trigger(mapInstance, 'resize');
      mapInstance.setCenter(center);
    });

    resizeObserver.observe(mapWrapperRef.current);

    return () => {
      resizeObserver.disconnect();
    };
  }, [mapInstance]);

  // 음식점 마커 전체 삭제
  const clearMarkers = () => {
    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current = [];
  };

  // 📍 내 위치 마커 생성/업데이트 (네이버 지도 문법)
  const updateUserMarker = (map, lat, lng) => {
    const { naver } = window;
    if (!map || !naver) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.setMap(null);
    }

    const marker = new naver.maps.Marker({
      position: new naver.maps.LatLng(lat, lng),
      map: map,
      zIndex: 3,
      icon: {
        url: 'https://t1.daumcdn.net/localimg/localimages/07/mapapidoc/marker_red.png',
        size: new naver.maps.Size(35, 39),
        scaledSize: new naver.maps.Size(35, 39),
        origin: new naver.maps.Point(0, 0),
        anchor: new naver.maps.Point(13, 37),
      },
    });

    userMarkerRef.current = marker;
  };

  // 화면에 장소 마커 표시 (네이버 지도 문법)
  const renderMarkers = (map, places) => {
    const { naver } = window;
    if (!map || !naver) return;
    clearMarkers();

    const newMarkers = places.map((place) => {
      const markerPosition = new naver.maps.LatLng(place.lat, place.lng);
      const marker = new naver.maps.Marker({
        position: markerPosition,
        map: map,
      });

      naver.maps.Event.addListener(marker, 'click', () => {
        setSelectedPlace(place);
      });

      return marker;
    });

    markersRef.current = newMarkers;
  };

  // 중심 좌표 기반 주변 음식점(FD6) 자동 검색 (카카오 Places 서비스 활용)
  const searchPlaces = (map, centerLat, centerLng) => {
    const { kakao } = window;
    if (!map || !kakao || !kakao.maps || !kakao.maps.services) return;

    const ps = new kakao.maps.services.Places();
    const searchPosition = new kakao.maps.LatLng(centerLat, centerLng);

    ps.categorySearch(
      'FD6',
      (data, status) => {
        if (status === kakao.maps.services.Status.OK) {
          const limitedData = data.slice(0, 10);

          const realPlaces = limitedData.map((place) => {
            const placeLat = parseFloat(place.y);
            const placeLng = parseFloat(place.x);
            const distance = getDistanceInKm(
              userLocationRef.current.lat,
              userLocationRef.current.lng,
              placeLat,
              placeLng
            );

            return {
              id: place.id,
              name: place.place_name,
              category: place.category_name ? place.category_name.split(' > ').pop() : '음식점',
              address: place.road_address_name || place.address_name,
              phone: place.phone,
              lat: placeLat,
              lng: placeLng,
              distance: `${distance.toFixed(1)}km`,
              placeUrl: place.place_url,
            };
          });

          setPlaceList(realPlaces);
          renderMarkers(map, realPlaces);
        } else {
          setPlaceList([]);
          clearMarkers();
        }
      },
      {
        location: searchPosition,
        radius: 3000,
        sort: kakao.maps.services.SortBy.DISTANCE,
      }
    );
  };

  // 우측 검색창 키워드 검색
  const handleSearchKeyword = (keyword) => {
    if (!mapInstance || !window.kakao || !window.kakao.maps.services || !window.naver) return;

    const { kakao, naver } = window;
    const ps = new kakao.maps.services.Places();

    const naverCenter = mapInstance.getCenter();
    const kakaoSearchCenter = new kakao.maps.LatLng(naverCenter.lat(), naverCenter.lng());

    ps.keywordSearch(
      keyword,
      (data, status) => {
        if (status === kakao.maps.services.Status.OK) {
          const limitedData = data.slice(0, 10);

          const searchResults = limitedData.map((place) => {
            const placeLat = parseFloat(place.y);
            const placeLng = parseFloat(place.x);
            const distance = getDistanceInKm(
              userLocationRef.current.lat,
              userLocationRef.current.lng,
              placeLat,
              placeLng
            );

            return {
              id: place.id,
              name: place.place_name,
              category: place.category_name ? place.category_name.split(' > ').pop() : '음식점',
              address: place.road_address_name || place.address_name,
              phone: place.phone,
              lat: placeLat,
              lng: placeLng,
              distance: `${distance.toFixed(1)}km`,
              placeUrl: place.place_url,
            };
          });

          setPlaceList(searchResults);
          renderMarkers(mapInstance, searchResults);

          if (searchResults.length > 0) {
            const firstPlace = searchResults[0];
            const moveLatLng = new naver.maps.LatLng(firstPlace.lat, firstPlace.lng);
            mapInstance.panTo(moveLatLng);
            setSelectedPlace(firstPlace);
          }
        } else {
          alert('검색 결과가 존재하지 않습니다.');
        }
      },
      {
        location: kakaoSearchCenter,
        radius: 5000,
      }
    );
  };

  // 내 위치로 이동 버튼 클릭 (최신 GPS 좌표 재조회 및 반영)
  const handleGoToMyLocation = async () => {
    if (!mapInstance || !window.naver) return;
    const { naver } = window;

    const currentPos = await fetchCurrentPosition();
    setUserLocation(currentPos);
    userLocationRef.current = currentPos;

    const myLatLng = new naver.maps.LatLng(currentPos.lat, currentPos.lng);
    mapInstance.setZoom(16);
    mapInstance.panTo(myLatLng);
    setSelectedPlace(null);
    updateUserMarker(mapInstance, currentPos.lat, currentPos.lng);
    searchPlaces(mapInstance, currentPos.lat, currentPos.lng);
  };

  // 우측 리스트에서 장소 클릭 시 지도 이동 및 상세 선택
  const handleSelectPlace = (place) => {
    if (!mapInstance || !place || !window.naver) return;
    const { naver } = window;
    const moveLatLng = new naver.maps.LatLng(place.lat, place.lng);

    mapInstance.setZoom(17);
    mapInstance.panTo(moveLatLng);
    setSelectedPlace(place);
  };

  // 네이버 지도 SDK 동적 로드 ('ko' | 'en')
  const loadNaverMapScript = (lang) => {
    return new Promise((resolve, reject) => {
      const sdkLang = normalizeLang(lang);
      const scriptId = 'naver-map-sdk';
      const existingScript = document.getElementById(scriptId);
      if (existingScript) {
        existingScript.remove();
      }
      if (window.naver) {
        delete window.naver;
      }

      const script = document.createElement('script');
      script.id = scriptId;
      script.type = 'text/javascript';
      script.async = true;
      script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${NAVER_CLIENT_ID}&language=${sdkLang}`;

      script.onload = () => resolve(window.naver);
      script.onerror = (err) => reject(err);

      document.head.appendChild(script);
    });
  };

  // 지도 초기화 + GPS 내 위치 가져오기 + 언어 변경 시 재초기화
  useEffect(() => {
    let isCancelled = false;

    const handleMapInit = async () => {
      const coords = await fetchCurrentPosition();

      try {
        await loadNaverMapScript(mapLang);
        if (isCancelled) return;

        const { naver, kakao } = window;
        if (!naver || !naver.maps) return;

        const prevMap = mapInstanceRef.current;
        const currentZoom = prevMap ? prevMap.getZoom() : 16;

        // GPS로 받아온 실제 좌표를 기준으로 상태 및 ref 갱신
        setUserLocation(coords);
        userLocationRef.current = coords;

        const map = new naver.maps.Map('map', {
          center: new naver.maps.LatLng(coords.lat, coords.lng),
          zoom: currentZoom,
        });

        setMapInstance(map);
        updateUserMarker(map, coords.lat, coords.lng);

        if (kakao && kakao.maps) {
          kakao.maps.load(() => {
            searchPlaces(map, coords.lat, coords.lng);
          });
        }

        naver.maps.Event.addListener(map, 'idle', () => {
          const center = map.getCenter();
          searchPlaces(map, center.lat(), center.lng());
        });
      } catch (err) {
        console.error('네이버 지도 로드 실패:', err);
      }
    };

    handleMapInit();

    return () => {
      isCancelled = true;
    };
  }, [mapLang]);

  return (
    <MainLayout
      rightContent={
        <Right
          selectedPlace={selectedPlace}
          placeList={placeList}
          onSelectPlace={handleSelectPlace}
          onMoveToMyLocation={handleGoToMyLocation}
          onSearchKeyword={handleSearchKeyword}
          language={mapLang}
          onLanguageChange={(nextLang) => setMapLang(normalizeLang(nextLang))}
        />
      }
    >
      <div ref={mapWrapperRef} style={{ width: '100%', height: '100%' }}>
        <div id="map" css={s.mapContainer} />
      </div>
    </MainLayout>
  );
}

export default Main;