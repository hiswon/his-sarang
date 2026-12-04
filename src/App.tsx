import React, { useState, useEffect } from 'react';
import { db } from './firebase';
import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  updateDoc,
  setDoc,
  getDoc,
  query,
  orderBy,
  Timestamp,
} from 'firebase/firestore';
import {
  Sparkles,
  CalendarHeart,
  Crown,
  Lock,
  Unlock,
  KeyRound,
  BookHeart,
  CheckSquare,
  BarChart3,
  CalendarDays,
  Plus,
  Trash2,
  Star,
  MessageCircleHeart,
  Send,
  Globe,
  EyeOff,
  Pencil,
  Check,
  X,
  GraduationCap,
} from 'lucide-react';
import './App.css';

interface CommentItem {
  id: string;
  author: string;
  text: string;
  createdAtText: string;
}

interface Diary {
  id: string;
  title: string;
  content: string;
  mood: string;
  date: string;
  isPublished?: boolean;
  ratingSum?: number;
  ratingCount?: number;
}

interface Todo {
  id: string;
  text: string;
  completed: boolean;
}

interface ExamScore {
  id: string;
  examName: string;
  subjects: {
    국어: number;
    영어: number;
    수학: number;
    과학: number;
    사회: number;
    역사: number;
  };
}

interface DdayItem {
  id: string;
  title: string;
  date: string;
}

type DayKey = '월' | '화' | '수' | '목' | '금';
type TimetableData = Record<DayKey, string[]>;

const SUBJECT_LIST = ['국어', '영어', '수학', '과학', '사회', '역사'] as const;
const DAYS: DayKey[] = ['월', '화', '수', '목', '금'];

const DEFAULT_DDAYS: DdayItem[] = [
  { id: 'default-highschool', title: '고등학교 입학', date: '2027-03-02' },
];

const DEFAULT_TIMETABLE: TimetableData = {
  월: ['국어', '수학', '영어', '과학', '사회', '체육', ''],
  화: ['영어', '역사', '수학', '국어', '음악', '미술', ''],
  수: ['수학', '과학', '국어', '영어', '기술·가정', '창체', ''],
  목: ['사회', '영어', '체육', '수학', '역사', '국어', ''],
  금: ['과학', '국어', '수학', '영어', '도덕', '동아리', ''],
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'diary' | 'todo' | 'scores' | 'timetable'>('diary');

  // 본인 인증 상태 (겉으로 잠금 화면을 드러내지 않고 '본인' 버튼 클릭 시에만 인증창 표시)
  const [diaryPassword, setDiaryPassword] = useState(
    () => localStorage.getItem('diaryPassword') || '0802'
  );
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState(false);
  const [showOwnerAuthModal, setShowOwnerAuthModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isChangingPw, setIsChangingPw] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');

  // 다중 디데이 상태 (본인만 추가/삭제 가능)
  const [ddays, setDdays] = useState<DdayItem[]>(() => {
    try {
      const saved = localStorage.getItem('ddayList');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore parse error
    }
    return DEFAULT_DDAYS;
  });
  const [newDdayTitle, setNewDdayTitle] = useState('');
  const [newDdayDate, setNewDdayDate] = useState('2027-05-15');
  const [isManagingDday, setIsManagingDday] = useState(false);

  // 일기장 상태
  const [diaries, setDiaries] = useState<Diary[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState('😊');
  const [isPublishedInput, setIsPublishedInput] = useState(true);

  // 공개 일기 댓글 & 별점 상태
  const [commentsByDiary, setCommentsByDiary] = useState<Record<string, CommentItem[]>>({});
  const [commentAuthor, setCommentAuthor] = useState<Record<string, string>>({});
  const [commentText, setCommentText] = useState<Record<string, string>>({});
  const [ratedDiaryIds, setRatedDiaryIds] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem('ratedDiaryIds') || '{}');
    } catch {
      return {};
    }
  });

  // 할 일(To-Do) 상태
  const [todos, setTodos] = useState<Todo[]>([]);
  const [todoInput, setTodoInput] = useState('');

  // 성적 기록장 상태
  const [scores, setScores] = useState<ExamScore[]>([]);
  const [selectedExam, setSelectedExam] = useState('1학기 중간고사');
  const [subjectInputs, setSubjectInputs] = useState<Record<string, string>>({
    국어: '',
    영어: '',
    수학: '',
    과학: '',
    사회: '',
    역사: '',
  });

  // 주간 시간표 상태
  const [timetable, setTimetable] = useState<TimetableData>(DEFAULT_TIMETABLE);
  const [isEditingTimetable, setIsEditingTimetable] = useState(false);

  useEffect(() => {
    fetchDiaries();
    fetchTodos();
    fetchScores();
    fetchTimetable();
  }, []);

  const fetchCommentsForDiary = async (diaryId: string) => {
    const q = query(collection(db, 'diaries', diaryId, 'comments'), orderBy('createdAt', 'asc'));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CommentItem));
    setCommentsByDiary((prev) => ({ ...prev, [diaryId]: list }));
  };

  const fetchDiaries = async () => {
    const q = query(collection(db, 'diaries'), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Diary));
    setDiaries(list);

    list
      .filter((item) => item.isPublished)
      .forEach((pub) => {
        fetchCommentsForDiary(pub.id);
      });
  };

  const fetchTodos = async () => {
    const q = query(collection(db, 'todos'), orderBy('createdAt', 'asc'));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Todo));
    setTodos(list);
  };

  const fetchScores = async () => {
    const q = query(collection(db, 'scores'), orderBy('createdAt', 'asc'));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as ExamScore));
    setScores(list);
  };

  const fetchTimetable = async () => {
    const docRef = doc(db, 'settings', 'timetable');
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      setTimetable(docSnap.data() as TimetableData);
    }
  };

  // 디데이 계산 및 본인 전용 관리
  const formatDday = (targetDateStr: string) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(targetDateStr);
    target.setHours(0, 0, 0, 0);
    if (Number.isNaN(target.getTime())) return 'D-?';
    const diff = Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diff === 0) return 'D-Day!';
    return diff > 0 ? `D-${diff}` : `D+${Math.abs(diff)}`;
  };

  const saveDdaysToStorage = (nextList: DdayItem[]) => {
    setDdays(nextList);
    localStorage.setItem('ddayList', JSON.stringify(nextList));
  };

  const handleAddDday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerUnlocked) return;
    if (!newDdayTitle.trim() || !newDdayDate) return;

    const item: DdayItem = {
      id: `${Date.now()}`,
      title: newDdayTitle.trim(),
      date: newDdayDate,
    };
    saveDdaysToStorage([...ddays, item]);
    setNewDdayTitle('');
  };

  const handleDeleteDday = (id: string) => {
    if (!isOwnerUnlocked) return;
    if (ddays.length <= 1) {
      alert('최소 1개의 디데이는 남겨두어야 해요!');
      return;
    }
    saveDdaysToStorage(ddays.filter((item) => item.id !== id));
  };

  // 본인 버튼 클릭 동작
  const handleOwnerButtonClick = () => {
    if (isOwnerUnlocked) {
      setIsOwnerUnlocked(false);
      setIsManagingDday(false);
      setIsChangingPw(false);
      setIsEditingTimetable(false);
    } else {
      setShowOwnerAuthModal((prev) => !prev);
      setPasswordError('');
      setPasswordInput('');
    }
  };

  const handleUnlockOwner = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === diaryPassword) {
      setIsOwnerUnlocked(true);
      setPasswordInput('');
      setPasswordError('');
      setShowOwnerAuthModal(false);
    } else {
      setPasswordError('비밀번호가 일치하지 않아요.');
    }
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPasswordInput.trim().length < 4) {
      alert('비밀번호는 4자리 이상으로 설정해 주세요!');
      return;
    }
    localStorage.setItem('diaryPassword', newPasswordInput.trim());
    setDiaryPassword(newPasswordInput.trim());
    setNewPasswordInput('');
    setIsChangingPw(false);
    alert('비밀번호가 변경되었어요!');
  };

  // 일기 저장 / 공개 전환 / 삭제
  const handleAddDiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerUnlocked) return;
    if (!title.trim() || !content.trim()) return;

    const todayStr = new Date().toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'short',
    });

    await addDoc(collection(db, 'diaries'), {
      title,
      content,
      mood,
      date: todayStr,
      isPublished: isPublishedInput,
      ratingSum: 0,
      ratingCount: 0,
      createdAt: Timestamp.now(),
    });

    setTitle('');
    setContent('');
    fetchDiaries();
  };

  const handleTogglePublish = async (diary: Diary) => {
    if (!isOwnerUnlocked) return;
    await updateDoc(doc(db, 'diaries', diary.id), {
      isPublished: !diary.isPublished,
    });
    fetchDiaries();
  };

  const handleDeleteDiary = async (id: string) => {
    if (!isOwnerUnlocked) return;
    if (!window.confirm('이 게시글을 정말 삭제할까요?')) return;
    await deleteDoc(doc(db, 'diaries', id));
    fetchDiaries();
  };

  // 공개 일기 별점 주기 (1~5점)
  const handleRateDiary = async (diary: Diary, stars: number) => {
    const prevStar = ratedDiaryIds[diary.id] || 0;
    const currentSum = diary.ratingSum || 0;
    const currentCount = diary.ratingCount || 0;

    let nextSum = currentSum;
    let nextCount = currentCount;

    if (prevStar === 0) {
      nextSum += stars;
      nextCount += 1;
    } else {
      nextSum = nextSum - prevStar + stars;
    }

    await updateDoc(doc(db, 'diaries', diary.id), {
      ratingSum: nextSum,
      ratingCount: nextCount,
    });

    const nextRated = { ...ratedDiaryIds, [diary.id]: stars };
    setRatedDiaryIds(nextRated);
    localStorage.setItem('ratedDiaryIds', JSON.stringify(nextRated));
    fetchDiaries();
  };

  // 공개 일기 댓글 등록 및 삭제(본인 전용)
  const handleAddComment = async (e: React.FormEvent, diaryId: string) => {
    e.preventDefault();
    const author = (commentAuthor[diaryId] || '').trim() || '방문자';
    const text = (commentText[diaryId] || '').trim();
    if (!text) return;

    const nowText = new Date().toLocaleString('ko-KR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    await addDoc(collection(db, 'diaries', diaryId, 'comments'), {
      author,
      text,
      createdAtText: nowText,
      createdAt: Timestamp.now(),
    });

    setCommentText((prev) => ({ ...prev, [diaryId]: '' }));
    fetchCommentsForDiary(diaryId);
  };

  const handleDeleteComment = async (diaryId: string, commentId: string) => {
    if (!isOwnerUnlocked) return;
    if (!window.confirm('이 댓글을 삭제할까요?')) return;
    await deleteDoc(doc(db, 'diaries', diaryId, 'comments', commentId));
    fetchCommentsForDiary(diaryId);
  };

  // 할 일 CRUD
  const handleAddTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!todoInput.trim()) return;

    await addDoc(collection(db, 'todos'), {
      text: todoInput,
      completed: false,
      createdAt: Timestamp.now(),
    });

    setTodoInput('');
    fetchTodos();
  };

  const handleToggleTodo = async (todo: Todo) => {
    await updateDoc(doc(db, 'todos', todo.id), {
      completed: !todo.completed,
    });
    fetchTodos();
  };

  const handleDeleteTodo = async (id: string) => {
    await deleteDoc(doc(db, 'todos', id));
    fetchTodos();
  };

  // 성적 CRUD
  const handleSaveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSubjects = {
      국어: Math.min(100, Math.max(0, Number(subjectInputs.국어) || 0)),
      영어: Math.min(100, Math.max(0, Number(subjectInputs.영어) || 0)),
      수학: Math.min(100, Math.max(0, Number(subjectInputs.수학) || 0)),
      과학: Math.min(100, Math.max(0, Number(subjectInputs.과학) || 0)),
      사회: Math.min(100, Math.max(0, Number(subjectInputs.사회) || 0)),
      역사: Math.min(100, Math.max(0, Number(subjectInputs.역사) || 0)),
    };

    const existing = scores.find((s) => s.examName === selectedExam);
    if (existing) {
      await updateDoc(doc(db, 'scores', existing.id), {
        subjects: parsedSubjects,
      });
    } else {
      await addDoc(collection(db, 'scores'), {
        examName: selectedExam,
        subjects: parsedSubjects,
        createdAt: Timestamp.now(),
      });
    }

    setSubjectInputs({ 국어: '', 영어: '', 수학: '', 과학: '', 사회: '', 역사: '' });
    fetchScores();
  };

  const handleDeleteScore = async (id: string) => {
    if (!window.confirm('이 시험 성적 기록을 삭제할까요?')) return;
    await deleteDoc(doc(db, 'scores', id));
    fetchScores();
  };

  const getAverage = (subjects: ExamScore['subjects']) => {
    const values = Object.values(subjects);
    const sum = values.reduce((acc, cur) => acc + cur, 0);
    return (sum / values.length).toFixed(1);
  };

  // 시간표 수정 및 저장
  const handleTimetableChange = (day: DayKey, periodIdx: number, value: string) => {
    setTimetable((prev) => {
      const updatedDay = [...prev[day]];
      updatedDay[periodIdx] = value;
      return { ...prev, [day]: updatedDay };
    });
  };

  const handleSaveTimetable = async () => {
    await setDoc(doc(db, 'settings', 'timetable'), timetable);
    setIsEditingTimetable(false);
  };

  const publishedDiaries = diaries.filter((d) => d.isPublished);
  const privateDiaries = diaries.filter((d) => !d.isPublished);

  return (
    <div className="page-wrapper">
      <div className="app-container">
        {/* 상단 우측 은은한 '본인' 버튼 */}
        <div className="top-owner-bar">
          <button
            type="button"
            className={`owner-trigger-btn ${isOwnerUnlocked ? 'unlocked' : ''}`}
            onClick={handleOwnerButtonClick}
            title={isOwnerUnlocked ? '본인 모드 종료' : '본인 인증'}
          >
            {isOwnerUnlocked ? (
              <>
                <Unlock size={14} />
                <span>본인 모드 ON</span>
              </>
            ) : (
              <>
                <Crown size={14} />
                <span>본인</span>
              </>
            )}
          </button>
        </div>

        {/* '본인' 버튼 클릭 시에만 열리는 깔끔한 인증창 */}
        {showOwnerAuthModal && !isOwnerUnlocked && (
          <div className="owner-auth-popover">
            <form onSubmit={handleUnlockOwner} className="owner-auth-form">
              <KeyRound size={16} className="icon-pink" />
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="본인 비밀번호 입력"
                autoFocus
              />
              <button type="submit" className="btn-small">
                확인
              </button>
              <button
                type="button"
                className="btn-icon-ghost"
                onClick={() => setShowOwnerAuthModal(false)}
                aria-label="닫기"
              >
                <X size={16} />
              </button>
            </form>
            {passwordError && <p className="error-msg">{passwordError}</p>}
          </div>
        )}

        {/* 상단 헤더 & 다중 디데이 배너 */}
        <header className="header">
          <div className="title-badge">
            <Sparkles size={15} />
            <span>열여섯 다이어리 & 아카이브</span>
          </div>
          <h1>사랑이의 중3 이야기</h1>
          <p className="subtitle">소중한 하루의 기록, 그리고 반짝이는 목표들</p>

          <div className="dday-panel">
            <div className="dday-panel-top">
              <span className="dday-panel-label">
                <CalendarHeart size={16} className="icon-pink" />
                <span>디데이 & 기념일</span>
              </span>
              {isOwnerUnlocked && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setIsManagingDday((prev) => !prev)}
                >
                  {isManagingDday ? '닫기' : '+ 디데이 추가/관리'}
                </button>
              )}
            </div>

            <div className="dday-list">
              {ddays.map((item) => (
                <div key={item.id} className="dday-chip">
                  <div>
                    <div className="dday-chip-title">{item.title}</div>
                    <div className="dday-chip-date">{item.date}</div>
                  </div>
                  <div className="dday-chip-right">
                    <span className="dday-count">{formatDday(item.date)}</span>
                    {isOwnerUnlocked && isManagingDday && (
                      <button
                        type="button"
                        className="btn-icon-delete"
                        onClick={() => handleDeleteDday(item.id)}
                        title="디데이 삭제"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* 본인 인증 후에만 열리는 디데이 추가 폼 */}
            {isOwnerUnlocked && isManagingDday && (
              <form onSubmit={handleAddDday} className="dday-add-form">
                <input
                  type="text"
                  value={newDdayTitle}
                  onChange={(e) => setNewDdayTitle(e.target.value)}
                  placeholder="기념일 이름 (예: 생일, 중간고사)"
                  required
                />
                <input
                  type="date"
                  value={newDdayDate}
                  onChange={(e) => setNewDdayDate(e.target.value)}
                  required
                />
                <button type="submit" className="btn-small">
                  추가
                </button>
              </form>
            )}
          </div>
        </header>

        {/* 탭 메뉴 */}
        <nav className="tab-nav">
          <button
            className={activeTab === 'diary' ? 'active' : ''}
            onClick={() => setActiveTab('diary')}
          >
            <BookHeart size={16} />
            <span>이야기</span>
          </button>
          <button
            className={activeTab === 'todo' ? 'active' : ''}
            onClick={() => setActiveTab('todo')}
          >
            <CheckSquare size={16} />
            <span>스터디</span>
          </button>
          <button
            className={activeTab === 'scores' ? 'active' : ''}
            onClick={() => setActiveTab('scores')}
          >
            <BarChart3 size={16} />
            <span>성적표</span>
          </button>
          <button
            className={activeTab === 'timetable' ? 'active' : ''}
            onClick={() => setActiveTab('timetable')}
          >
            <CalendarDays size={16} />
            <span>시간표</span>
          </button>
        </nav>

        {/* 1. 이야기(게시판 + 본인 전용 비밀 일기장) 탭 */}
        {activeTab === 'diary' && (
          <main className="content-section">
            {/* 본인 인증 시에만 나타나는 비밀 일기 작성 및 비밀글 보관함 */}
            {isOwnerUnlocked && (
              <section className="owner-diary-workspace">
                <div className="diary-security-bar">
                  <span className="workspace-badge">
                    <Sparkles size={14} /> 사랑이 전용 공간
                  </span>
                  <div className="security-actions">
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => setIsChangingPw(!isChangingPw)}
                    >
                      <KeyRound size={13} /> 비밀번호 변경
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={handleOwnerButtonClick}
                    >
                      <Lock size={13} /> 나가기
                    </button>
                  </div>
                </div>

                {isChangingPw && (
                  <form onSubmit={handleChangePassword} className="pw-change-box">
                    <input
                      type="password"
                      placeholder="새 비밀번호 (4자리 이상)"
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                    />
                    <button type="submit" className="btn-small">
                      변경 완료
                    </button>
                  </form>
                )}

                <form onSubmit={handleAddDiary} className="diary-form">
                  <div className="form-top">
                    <input
                      type="text"
                      placeholder="오늘의 제목을 적어봐!"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                    <select value={mood} onChange={(e) => setMood(e.target.value)}>
                      <option value="😊">😊 행복</option>
                      <option value="🥳">🥳 신남</option>
                      <option value="😐">😐 평범</option>
                      <option value="😢">😢 속상</option>
                      <option value="😤">😤 열공</option>
                    </select>
                  </div>
                  <textarea
                    placeholder="오늘 학교에서 있었던 일, 기분, 생각들을 자유롭게 기록해 봐..."
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={4}
                    required
                  />
                  <label className="publish-checkbox-label">
                    <input
                      type="checkbox"
                      checked={isPublishedInput}
                      onChange={(e) => setIsPublishedInput(e.target.checked)}
                    />
                    <Globe size={15} className="icon-pink" />
                    <span>게시하기 (체크 해제 시 나만 보는 비공개 일기로 저장돼요)</span>
                  </label>
                  <button type="submit" className="btn-primary">
                    <Plus size={17} /> 기록 저장하기
                  </button>
                </form>

                {/* 나만 보는 비공개 일기 목록 */}
                {privateDiaries.length > 0 && (
                  <div className="private-box">
                    <h3 className="section-subheading">
                      <Lock size={15} className="icon-pink" />
                      <span>나만 보는 비밀 일기 ({privateDiaries.length})</span>
                    </h3>
                    <div className="diary-list">
                      {privateDiaries.map((item) => (
                        <div key={item.id} className="diary-card private-card">
                          <div className="diary-card-header">
                            <span className="diary-mood">{item.mood}</span>
                            <h3>{item.title}</h3>
                            <span className="status-badge private">비공개</span>
                            <button
                              onClick={() => handleDeleteDiary(item.id)}
                              className="btn-icon-delete"
                              title="일기 삭제"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                          <span className="diary-date">{item.date}</span>
                          <p className="diary-body">{item.content}</p>
                          <div className="diary-card-footer">
                            <button
                              type="button"
                              className="btn-outline"
                              onClick={() => handleTogglePublish(item)}
                            >
                              <Globe size={13} /> 게시글로 공개하기
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 일반 방문자와 본인 모두에게 자연스럽게 보이는 공개 게시글 피드 */}
            <section className="public-feed-section">
              <div className="feed-header-row">
                <h3 className="section-subheading">
                  <Sparkles size={16} className="icon-pink" />
                  <span>오늘의 이야기 ({publishedDiaries.length})</span>
                </h3>
              </div>

              {publishedDiaries.length === 0 ? (
                <p className="empty-msg">아직 올라온 이야기가 없어요. 곧 멋진 글이 올라올 거예요 ✨</p>
              ) : (
                <div className="diary-list">
                  {publishedDiaries.map((pub) => {
                    const count = pub.ratingCount || 0;
                    const sum = pub.ratingSum || 0;
                    const avgRating = count > 0 ? (sum / count).toFixed(1) : '0.0';
                    const myStar = ratedDiaryIds[pub.id] || 0;
                    const comments = commentsByDiary[pub.id] || [];

                    return (
                      <article key={pub.id} className="diary-card public-card">
                        <div className="diary-card-header">
                          <span className="diary-mood">{pub.mood}</span>
                          <h3>{pub.title}</h3>
                          <span className="avg-rating-pill">
                            <Star size={13} fill="#ffb703" color="#ffb703" />
                            <span>{avgRating}</span>
                            <small>({count})</small>
                          </span>
                        </div>

                        <div className="diary-meta-row">
                          <span className="diary-date">{pub.date}</span>
                          {isOwnerUnlocked && (
                            <div className="owner-post-controls">
                              <button
                                type="button"
                                className="btn-mini-ghost"
                                onClick={() => handleTogglePublish(pub)}
                                title="비공개로 전환"
                              >
                                <EyeOff size={13} /> 숨기기
                              </button>
                              <button
                                type="button"
                                className="btn-mini-danger"
                                onClick={() => handleDeleteDiary(pub.id)}
                                title="게시글 삭제"
                              >
                                <Trash2 size={13} /> 글 삭제
                              </button>
                            </div>
                          )}
                        </div>

                        <p className="diary-body">{pub.content}</p>

                        {/* 별점 주기 */}
                        <div className="star-rating-box">
                          <span className="star-label">별점 응원</span>
                          <div className="star-buttons">
                            {[1, 2, 3, 4, 5].map((starNum) => (
                              <button
                                key={starNum}
                                type="button"
                                className={`star-btn ${starNum <= myStar ? 'active' : ''}`}
                                onClick={() => handleRateDiary(pub, starNum)}
                                aria-label={`${starNum}점`}
                              >
                                <Star
                                  size={18}
                                  fill={starNum <= myStar ? '#ffb703' : 'none'}
                                  color={starNum <= myStar ? '#ffb703' : '#ccc'}
                                />
                              </button>
                            ))}
                          </div>
                          {myStar > 0 && <span className="my-star-hint">{myStar}점 완료</span>}
                        </div>

                        {/* 댓글 목록 및 작성 (본인 인증 시 악성 댓글 삭제 아이콘 표시) */}
                        <div className="comments-box">
                          <div className="comments-title">
                            <MessageCircleHeart size={14} className="icon-pink" />
                            <span>댓글 {comments.length}개</span>
                          </div>

                          {comments.length > 0 && (
                            <ul className="comment-list">
                              {comments.map((c) => (
                                <li key={c.id} className="comment-item">
                                  <div className="comment-meta">
                                    <div className="comment-author-wrap">
                                      <strong>{c.author}</strong>
                                      <span>{c.createdAtText}</span>
                                    </div>
                                    {isOwnerUnlocked && (
                                      <button
                                        type="button"
                                        className="btn-icon-delete"
                                        onClick={() => handleDeleteComment(pub.id, c.id)}
                                        title="댓글 삭제"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    )}
                                  </div>
                                  <p>{c.text}</p>
                                </li>
                              ))}
                            </ul>
                          )}

                          <form
                            onSubmit={(e) => handleAddComment(e, pub.id)}
                            className="comment-form"
                          >
                            <input
                              type="text"
                              className="comment-author-input"
                              placeholder="닉네임"
                              value={commentAuthor[pub.id] || ''}
                              onChange={(e) =>
                                setCommentAuthor((prev) => ({ ...prev, [pub.id]: e.target.value }))
                              }
                              maxLength={12}
                            />
                            <input
                              type="text"
                              className="comment-text-input"
                              placeholder="따뜻한 댓글을 남겨보세요!"
                              value={commentText[pub.id] || ''}
                              onChange={(e) =>
                                setCommentText((prev) => ({ ...prev, [pub.id]: e.target.value }))
                              }
                            />
                            <button type="submit" className="btn-small" aria-label="댓글 등록">
                              <Send size={14} />
                            </button>
                          </form>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </main>
        )}

        {/* 2. 할 일 목록 화면 */}
        {activeTab === 'todo' && (
          <main className="content-section">
            <form onSubmit={handleAddTodo} className="todo-form">
              <input
                type="text"
                placeholder="오늘 끝낼 공부나 할 일을 적어보세요! (예: 영단어 30개 암기)"
                value={todoInput}
                onChange={(e) => setTodoInput(e.target.value)}
              />
              <button type="submit" className="btn-primary">
                <Plus size={16} /> 추가
              </button>
            </form>

            <ul className="todo-list">
              {todos.length === 0 ? (
                <p className="empty-msg">등록된 할 일이 없어요. 오늘의 목표를 세워봐요! 💪</p>
              ) : (
                todos.map((todo) => (
                  <li key={todo.id} className={`todo-item ${todo.completed ? 'completed' : ''}`}>
                    <label>
                      <input
                        type="checkbox"
                        checked={todo.completed}
                        onChange={() => handleToggleTodo(todo)}
                      />
                      <span>{todo.text}</span>
                    </label>
                    <button
                      onClick={() => handleDeleteTodo(todo.id)}
                      className="btn-icon-delete"
                      aria-label="삭제"
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))
              )}
            </ul>
          </main>
        )}

        {/* 3. 중간·기말고사 성적 기록장 & 그래프 */}
        {activeTab === 'scores' && (
          <main className="content-section">
            <form onSubmit={handleSaveScore} className="score-form">
              <div className="score-form-header">
                <label htmlFor="exam-select">
                  <GraduationCap size={17} className="icon-pink" />
                  <span>시험 선택</span>
                </label>
                <select
                  id="exam-select"
                  value={selectedExam}
                  onChange={(e) => setSelectedExam(e.target.value)}
                >
                  <option value="1학기 중간고사">1학기 중간고사</option>
                  <option value="1학기 기말고사">1학기 기말고사</option>
                  <option value="2학기 중간고사">2학기 중간고사</option>
                  <option value="2학기 기말고사">2학기 기말고사</option>
                </select>
              </div>

              <div className="subject-inputs-grid">
                {SUBJECT_LIST.map((subj) => (
                  <div key={subj} className="subject-input-item">
                    <span>{subj}</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      placeholder="점수"
                      value={subjectInputs[subj]}
                      onChange={(e) =>
                        setSubjectInputs((prev) => ({ ...prev, [subj]: e.target.value }))
                      }
                      required
                    />
                  </div>
                ))}
              </div>
              <button type="submit" className="btn-primary">
                <BarChart3 size={16} /> 성적 기록 및 그래프 반영
              </button>
            </form>

            <div className="score-list">
              {scores.length === 0 ? (
                <p className="empty-msg">아직 입력된 시험 점수가 없어요. 목표 점수를 기록해 봐요! 📈</p>
              ) : (
                scores.map((exam) => (
                  <div key={exam.id} className="score-card">
                    <div className="score-card-header">
                      <div>
                        <h3>{exam.examName}</h3>
                        <span className="score-avg">평균 {getAverage(exam.subjects)}점</span>
                      </div>
                      <button
                        onClick={() => handleDeleteScore(exam.id)}
                        className="btn-icon-delete"
                        aria-label="성적 삭제"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div className="score-bars">
                      {SUBJECT_LIST.map((subj) => {
                        const val = exam.subjects[subj] ?? 0;
                        return (
                          <div key={subj} className="bar-row">
                            <span className="bar-label">{subj}</span>
                            <div className="bar-track">
                              <div className="bar-fill" style={{ width: `${val}%` }} />
                            </div>
                            <span className="bar-value">{val}점</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </main>
        )}

        {/* 4. 우리 반 주간 시간표 */}
        {activeTab === 'timetable' && (
          <main className="content-section">
            <div className="timetable-header">
              <h3>
                <CalendarDays size={17} className="icon-pink" />
                <span>중3 우리 반 주간 시간표</span>
              </h3>
              {isEditingTimetable ? (
                <button onClick={handleSaveTimetable} className="btn-small">
                  <Check size={14} /> 저장 완료
                </button>
              ) : (
                <button onClick={() => setIsEditingTimetable(true)} className="btn-outline">
                  <Pencil size={13} /> 시간표 수정
                </button>
              )}
            </div>

            <div className="timetable-wrapper">
              <table className="timetable-table">
                <thead>
                  <tr>
                    <th>교시</th>
                    {DAYS.map((day) => (
                      <th key={day}>{day}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[0, 1, 2, 3, 4, 5, 6].map((periodIdx) => (
                    <tr key={periodIdx}>
                      <td className="period-cell">{periodIdx + 1}교시</td>
                      {DAYS.map((day) => (
                        <td key={day}>
                          {isEditingTimetable ? (
                            <input
                              type="text"
                              className="timetable-input"
                              value={timetable[day]?.[periodIdx] || ''}
                              onChange={(e) =>
                                handleTimetableChange(day, periodIdx, e.target.value)
                              }
                              placeholder="-"
                            />
                          ) : (
                            <span className="subject-cell">
                              {timetable[day]?.[periodIdx] || '-'}
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}