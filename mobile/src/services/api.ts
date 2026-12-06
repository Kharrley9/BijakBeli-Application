import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../constants';
import { tNow } from '../i18n';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

api.interceptors.request.use(
  async (config) => {
    try {
      const token = await AsyncStorage.getItem('token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (error) {
      console.error('Error fetching token from storage', error);
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    return response.data;
  },
  (error) => {
    console.error('API Error Details:');
    console.error('URL:', error.config?.url);
    console.error('Message:', error.message);
    if (error.response) {
      console.error('Response Status:', error.response.status);
      console.error('Response Data:', error.response.data);
    } else if (error.request) {
      console.error('Request was made but no response received. Network error or CORS issue.');
    }
    // No response at all: the server is off or unreachable (wrong network/IP), not a bad password
    const message = error.response
      ? tNow(error.response.data?.message || 'Something went wrong')
      : tNow("Can't reach the BijakBeli server ({url}). Check that the server is running and your phone is on the same Wi-Fi as the PC.", { url: API_URL });
    return Promise.reject(new Error(message));
  }
);

export default api;
