import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// 본인의 Firebase 프로젝트 설정값으로 교체해주세요
const firebaseConfig = {
  apiKey: "AIzaSyDXMKjK3HTEMxvRm3es9US3ov3IYTXpyUE",
  authDomain: "cweb-ab8f3.firebaseapp.com",
  databaseURL: "https://cweb-ab8f3-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "cweb-ab8f3",
  storageBucket: "cweb-ab8f3.firebasestorage.app",
  messagingSenderId: "494231598047",
  appId: "1:494231598047:web:60de311d4673b06095ca6a",
  measurementId: "G-T0KBME3SL1"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
