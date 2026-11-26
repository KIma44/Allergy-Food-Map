/** @jsxImportSource @emotion/react */
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as s from './styles';
import api from '../../../api/api';

export function Login({ setIsLoggedIn }) {
  const navigate = useNavigate();

  // 현재 설정된 언어 가져오기 ('ko' | 'en')
  const rawLang = localStorage.getItem('appLanguage');
  const currentLang = rawLang === 'en' ? 'en' : 'ko';

  const [formData, setFormData] = useState({ email: '', password: '' });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const response = await api.post('/api/login', {
        email: formData.email,
        password: formData.password,
      });

      const { accessToken, refreshToken, name, profile, role } = response.data;

      if (accessToken) localStorage.setItem('accessToken', accessToken);
      if (refreshToken) localStorage.setItem('refreshToken', refreshToken);
      if (name) localStorage.setItem('userName', name);
      if (role) localStorage.setItem('userRole', role);

      localStorage.setItem('userEmail', formData.email);
      if (profile) {
        localStorage.setItem('userProfile', profile);
      } else {
        localStorage.removeItem('userProfile');
      }

      try {
        const allergyResponse = await api.get('/api/users/allergies', {
          headers: { Authorization: `Bearer ${accessToken}` }
        });

        const allergies = allergyResponse.data.map(item => item.allergyName || item);
        localStorage.setItem('userAllergies', JSON.stringify(allergies));
      } catch (allergyError) {
        console.error('알레르기 정보 조회 실패:', allergyError);
        localStorage.setItem('userAllergies', JSON.stringify([]));
      }

      if (setIsLoggedIn) setIsLoggedIn(true);

      alert(
        currentLang === 'en'
          ? 'Successfully logged in!'
          : '성공적으로 로그인되었습니다!'
      );
      navigate('/');
    } catch (error) {
      console.error('로그인 실패:', error);
      alert(
        error.response?.data?.message ||
          (currentLang === 'en'
            ? 'Invalid email or password.'
            : '이메일 또는 비밀번호가 올바르지 않습니다.')
      );
    }
  };

  return (
    <div css={s.container}>
      <div css={s.card}>
        {/* 💡 뒤로 가기 버튼과 타이틀 헤더 영역 */}
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: '20px', gap: '12px' }}>
          <button
            type="button"
            onClick={() => navigate(-1)}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '20px',
              cursor: 'pointer',
              padding: '4px 8px',
              color: '#333'
            }}
            aria-label="뒤로 가기"
          >
            ←
          </button>
          <h2 css={s.title} style={{ margin: 0 }}>
            {currentLang === 'en' ? 'Login' : '로그인'}
          </h2>
        </div>

        <form css={s.form} onSubmit={handleSubmit}>
          <div css={s.inputGroup}>
            <label css={s.label}>
              {currentLang === 'en' ? 'Email' : '이메일'}
            </label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              required
              placeholder={
                currentLang === 'en' ? 'Enter your email' : '이메일을 입력하세요'
              }
              css={s.input}
            />
          </div>
          <div css={s.inputGroup}>
            <label css={s.label}>
              {currentLang === 'en' ? 'Password' : '비밀번호'}
            </label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              required
              placeholder={
                currentLang === 'en' ? 'Enter your password' : '비밀번호를 입력하세요'
              }
              css={s.input}
            />
          </div>
          <button type="submit" css={s.submitButton}>
            {currentLang === 'en' ? 'Login' : '로그인'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default Login;