import React, { useState, useEffect, useMemo } from 'react';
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
  TrendingUp,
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

type GradeKey = '중1' | '중2' | '중3' | '고1' | '고2' | '고3';
type SemesterKey = '1학기' | '2학기';
type ExamTypeKey = '중간고사' | '기말고사';

interface ExamScore {
  id: string;
  grade: GradeKey;
  semester: SemesterKey;
  examType: ExamTypeKey;
  examName: string;
  scores: Record<string, number>;
}

interface DdayItem {
  id: string;
  title: string;
  date: string;
}

type DayKey = '월' | '화' | '수' | '목' | '금';
type TimetableData = Record<DayKey, string[]>;

interface TabVisibility {
  todo: boolean;
  scores: boolean;
  timetable: boolean;
}

const GRADES: GradeKey[] = ['중1', '중2', '중3', '고1', '고2', '고3'];
const SEMESTERS: SemesterKey[] = ['1학기', '2학기'];
const EXAM_TYPES: ExamTypeKey[] = ['중간고사', '기말고사'];
const DEFAULT_SUBJECTS = ['국어', '영어', '수학', '과학', '사회', '역사'];
const DAYS: DayKey[] = ['월', '화', '수', '목', '금'];

const DEFAULT_VISIBILITY: TabVisibility = {
  todo: true,
  scores: true,
  timetable: true,
};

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

  // 본인 인증 상태
  const [diaryPassword, setDiaryPassword] = useState(
    () => localStorage.getItem('diaryPassword') || '0802'
  );
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState(false);
  const [showOwnerAuthModal, setShowOwnerAuthModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isChangingPw, setIsChangingPw] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');

  // 스터디 / 성적표 / 시간표 게시 여부 (숨김 시 외부인에게 미노출)
  const [tabVisibility, setTabVisibility] = useState<TabVisibility>(DEFAULT_VISIBILITY);

  // 다중 디데이 상태 (본인만 추가/삭제 가능)
  const [ddays, setDdays] = useState<DdayItem[]>(() => {
    try {
      const saved = localStorage.getItem('ddayList');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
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
  const [publishChoice, setPublishChoice] = useState<'published' | 'hidden'>('published');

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
  const [subjects, setSubjects] = useState<string[]>(DEFAULT_SUBJECTS);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [examRecords, setExamRecords] = useState<ExamScore[]>([]);
  const [selectedGrade, setSelectedGrade] = useState<GradeKey>('중3');
  const [selectedSemester, setSelectedSemester] = useState<SemesterKey>('1학기');
  const [selectedExamType, setSelectedExamType] = useState<ExamTypeKey>('중간고사');
  const [subjectScoreInputs, setSubjectScoreInputs] = useState<Record<string, string>>({});
  const [compareSubject, setCompareSubject] = useState<string>('국어');

  // 주간 시간표 상태
  const [timetable, setTimetable] = useState<TimetableData>(DEFAULT_TIMETABLE);
  const [isEditingTimetable, setIsEditingTimetable] = useState(false);

  useEffect(() => {
    fetchDiaries();
    fetchTodos();
    fetchSubjectsAndScores();
    fetchTimetable();
    fetchTabVisibility();
  }, []);

  const allKnownSubjects = useMemo(() => {
    const fromRecords: string[] = [];
    examRecords.forEach((rec) => {
      Object.keys(rec.scores || {}).forEach((k) => {
        if (!fromRecords.includes(k)) fromRecords.push(k);
      });
    });
    return [...subjects, ...fromRecords.filter((k) => !subjects.includes(k))];
  }, [subjects, examRecords]);

  useEffect(() => {
    if (allKnownSubjects.length > 0 && !allKnownSubjects.includes(compareSubject)) {
      setCompareSubject(allKnownSubjects[0]);
    }
  }, [allKnownSubjects, compareSubject]);

  const requireOwner = () => {
    if (!isOwnerUnlocked) {
      setShowOwnerAuthModal(true);
      setPasswordError('사랑이 본인 인증 후 이용할 수 있어요.');
      return false;
    }
    return true;
  };

  const fetchTabVisibility = async () => {
    const snap = await getDoc(doc(db, 'settings', 'tabVisibility'));
    if (snap.exists()) {
      const data = snap.data() as Partial<TabVisibility>;
      setTabVisibility({
        todo: data.todo ?? true,
        scores: data.scores ?? true,
        timetable: data.timetable ?? true,
      });
    }
  };

  const handleToggleTabVisibility = async (key: keyof TabVisibility) => {
    if (!requireOwner()) return;
    const next: TabVisibility = {
      ...tabVisibility,
      [key]: !tabVisibility[key],
    };
    setTabVisibility(next);
    await setDoc(doc(db, 'settings', 'tabVisibility'), next);
  };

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

  const fetchSubjectsAndScores = async () => {
    const subjSnap = await getDoc(doc(db, 'settings', 'subjects'));
    if (subjSnap.exists() && Array.isArray(subjSnap.data().list) && subjSnap.data().list.length > 0) {
      setSubjects(subjSnap.data().list as string[]);
    }

    const q = query(collection(db, 'scores'), orderBy('createdAt', 'asc'));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((d) => {
      const data = d.data();
      const rawScores = (data.scores || data.subjects || {}) as Record<string, number>;
      const grade = (data.grade || '중3') as GradeKey;
      const semester = (data.semester || '1학기') as SemesterKey;
      const examType = (data.examType || '중간고사') as ExamTypeKey;
      const examName = data.examName || `${grade} ${semester} ${examType}`;
      return {
        id: d.id,
        grade,
        semester,
        examType,
        examName,
        scores: rawScores,
      } as ExamScore;
    });
    setExamRecords(list);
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
    if (!requireOwner()) return;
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
    if (!requireOwner()) return;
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

  // 일기 저장 / 게시·숨김 전환 / 삭제 (본인 전용)
  const handleAddDiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireOwner()) return;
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
      isPublished: publishChoice === 'published',
      ratingSum: 0,
      ratingCount: 0,
      createdAt: Timestamp.now(),
    });

    setTitle('');
    setContent('');
    fetchDiaries();
  };

  const handleSetPublishStatus = async (diaryId: string, nextPublished: boolean) => {
    if (!requireOwner()) return;
    await updateDoc(doc(db, 'diaries', diaryId), {
      isPublished: nextPublished,
    });
    fetchDiaries();
  };

  const handleDeleteDiary = async (id: string) => {
    if (!requireOwner()) return;
    if (!window.confirm('이 글을 정말 삭제할까요?')) return;
    await deleteDoc(doc(db, 'diaries', id));
    fetchDiaries();
  };

  // 공개 일기 별점 주기 (방문자/본인 모두 가능)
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

  // 공개 일기 댓글 등록(누구나) 및 삭제(본인 전용)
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
    if (!requireOwner()) return;
    if (!window.confirm('이 댓글을 삭제할까요?')) return;
    await deleteDoc(doc(db, 'diaries', diaryId, 'comments', commentId));
    fetchCommentsForDiary(diaryId);
  };

  // 할 일 CRUD (본인 전용)
  const handleAddTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireOwner()) return;
    if (!todoInput.trim()) return;

    await addDoc(collection(db, 'todos'), {
      text: todoInput.trim(),
      completed: false,
      createdAt: Timestamp.now(),
    });

    setTodoInput('');
    fetchTodos();
  };

  const handleToggleTodo = async (todo: Todo) => {
    if (!requireOwner()) return;
    await updateDoc(doc(db, 'todos', todo.id), {
      completed: !todo.completed,
    });
    fetchTodos();
  };

  const handleDeleteTodo = async (id: string) => {
    if (!requireOwner()) return;
    await deleteDoc(doc(db, 'todos', id));
    fetchTodos();
  };

  // 과목 추가 / 삭제 (본인 전용)
  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireOwner()) return;
    const trimmed = newSubjectName.trim();
    if (!trimmed) return;
    if (subjects.includes(trimmed)) {
      alert('이미 등록된 과목이에요!');
      return;
    }

    const updated = [...subjects, trimmed];
    setSubjects(updated);
    setNewSubjectName('');
    await setDoc(doc(db, 'settings', 'subjects'), { list: updated });
  };

  const handleDeleteSubject = async (subjToRemove: string) => {
    if (!requireOwner()) return;
    if (subjects.length <= 1) {
      alert('최소 1개의 과목은 남겨두어야 해요!');
      return;
    }
    if (!window.confirm(`'${subjToRemove}' 과목을 목록에서 삭제할까요?`)) return;

    const updated = subjects.filter((s) => s !== subjToRemove);
    setSubjects(updated);
    await setDoc(doc(db, 'settings', 'subjects'), { list: updated });
  };

  // 성적 저장 / 삭제 (본인 전용)
  const handleSaveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireOwner()) return;

    const parsedScores: Record<string, number> = {};
    let hasAnyScore = false;

    subjects.forEach((subj) => {
      const raw = subjectScoreInputs[subj];
      if (raw !== undefined && raw !== '') {
        parsedScores[subj] = Math.min(100, Math.max(0, Number(raw) || 0));
        hasAnyScore = true;
      }
    });

    if (!hasAnyScore) {
      alert('최소 한 과목 이상의 점수를 입력해 주세요!');
      return;
    }

    const examName = `${selectedGrade} ${selectedSemester} ${selectedExamType}`;
    const existing = examRecords.find(
      (r) =>
        r.grade === selectedGrade &&
        r.semester === selectedSemester &&
        r.examType === selectedExamType
    );

    if (existing) {
      await updateDoc(doc(db, 'scores', existing.id), {
        grade: selectedGrade,
        semester: selectedSemester,
        examType: selectedExamType,
        examName,
        scores: { ...existing.scores, ...parsedScores },
      });
    } else {
      await addDoc(collection(db, 'scores'), {
        grade: selectedGrade,
        semester: selectedSemester,
        examType: selectedExamType,
        examName,
        scores: parsedScores,
        createdAt: Timestamp.now(),
      });
    }

    setSubjectScoreInputs({});
    fetchSubjectsAndScores();
  };

  const handleDeleteScore = async (id: string) => {
    if (!requireOwner()) return;
    if (!window.confirm('이 시험 성적 기록을 삭제할까요?')) return;
    await deleteDoc(doc(db, 'scores', id));
    fetchSubjectsAndScores();
  };

  const getExamAverage = (recordScores: Record<string, number>) => {
    const vals = Object.values(recordScores).filter((v) => typeof v === 'number' && !Number.isNaN(v));
    if (vals.length === 0) return '0.0';
    return (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1);
  };

  // 학년별 평균 계산 (중1 ~ 고3)
  const gradeAverages = useMemo(() => {
    return GRADES.map((grade) => {
      const matching = examRecords.filter((r) => r.grade === grade);
      const allVals: number[] = [];
      matching.forEach((rec) => {
        Object.values(rec.scores || {}).forEach((v) => {
          if (typeof v === 'number' && !Number.isNaN(v)) allVals.push(v);
        });
      });
      const avg =
        allVals.length > 0
          ? (allVals.reduce((acc, cur) => acc + cur, 0) / allVals.length).toFixed(1)
          : null;
      return {
        grade,
        examCount: matching.length,
        avg,
      };
    });
  }, [examRecords]);

  // 입력 순서와 무관하게 중1~고3 / 1,2학기 / 중간,기말 순서로 정렬
  const sortedExamRecords = useMemo(() => {
    return [...examRecords].sort((a, b) => {
      const gradeDiff = GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade);
      if (gradeDiff !== 0) return gradeDiff;

      const semDiff = SEMESTERS.indexOf(a.semester) - SEMESTERS.indexOf(b.semester);
      if (semDiff !== 0) return semDiff;

      return EXAM_TYPES.indexOf(a.examType) - EXAM_TYPES.indexOf(b.examType);
    });
  }, [examRecords]);

  // 과목별 시기별 비교: 실제로 점수가 입력된 시험 기록만 시간순으로 추출
  const recordedSubjectHistory = useMemo(() => {
    const gradeOrder = (g: GradeKey) => GRADES.indexOf(g);
    const semOrder = (s: SemesterKey) => SEMESTERS.indexOf(s);
    const examOrder = (e: ExamTypeKey) => EXAM_TYPES.indexOf(e);

    const items: {
      id: string;
      label: string;
      score: number;
    }[] = [];

    examRecords.forEach((rec) => {
      const val = rec.scores?.[compareSubject];
      if (typeof val === 'number' && !Number.isNaN(val)) {
        items.push({
          id: rec.id,
          label: `${rec.grade} ${rec.semester} ${rec.examType}`,
          score: val,
        });
      }
    });

    items.sort((a, b) => {
      const recA = examRecords.find((r) => r.id === a.id)!;
      const recB = examRecords.find((r) => r.id === b.id)!;
      if (gradeOrder(recA.grade) !== gradeOrder(recB.grade)) {
        return gradeOrder(recA.grade) - gradeOrder(recB.grade);
      }
      if (semOrder(recA.semester) !== semOrder(recB.semester)) {
        return semOrder(recA.semester) - semOrder(recB.semester);
      }
      return examOrder(recA.examType) - examOrder(recB.examType);
    });

    return items;
  }, [examRecords, compareSubject]);


  // 시간표 수정 및 저장 (본인 전용)
  const handleStartEditTimetable = () => {
    if (!requireOwner()) return;
    setIsEditingTimetable(true);
  };

  const handleTimetableChange = (day: DayKey, periodIdx: number, value: string) => {
    setTimetable((prev) => {
      const updatedDay = [...prev[day]];
      updatedDay[periodIdx] = value;
      return { ...prev, [day]: updatedDay };
    });
  };

  const handleSaveTimetable = async () => {
    if (!requireOwner()) return;
    await setDoc(doc(db, 'settings', 'timetable'), timetable);
    setIsEditingTimetable(false);
  };

  const publishedDiaries = diaries.filter((d) => d.isPublished);
  const hiddenDiaries = diaries.filter((d) => !d.isPublished);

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
                <span>사랑이 로그인 중</span>
              </>
            ) : (
              <>
                <Crown size={14} />
                <span>본인</span>
              </>
            )}
          </button>
        </div>

        {/* '본인' 버튼 클릭 시에만 열리는 인증창 */}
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
                로그인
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
            <span>사랑이의 성장 다이어리</span>
          </div>
          <h1>사랑이의 학교 & 일상</h1>
          <p className="subtitle">소중한 하루의 기록, 목표, 그리고 성적 성장 노트</p>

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

            {isOwnerUnlocked && isManagingDday && (
              <form onSubmit={handleAddDday} className="dday-add-form">
                <input
                  type="text"
                  value={newDdayTitle}
                  onChange={(e) => setNewDdayTitle(e.target.value)}
                  placeholder="기념일 이름 (예: 생일, 기말고사)"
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

        {/* 1. 이야기(게시판 + 본인 전용 글쓰기/게시·숨김 관리) 탭 */}
        {activeTab === 'diary' && (
          <main className="content-section">
            {isOwnerUnlocked && (
              <section className="owner-diary-workspace">
                <div className="diary-security-bar">
                  <span className="workspace-badge">
                    <Sparkles size={14} /> 사랑이 글쓰기 & 공개 설정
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
                      <Lock size={13} /> 로그아웃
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
                    placeholder="오늘 있었던 일, 생각, 기록들을 자유롭게 적어봐..."
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={4}
                    required
                  />

                  <div className="publish-choice-row">
                    <span className="publish-choice-label">공개 여부:</span>
                    <label className="radio-pill">
                      <input
                        type="radio"
                        name="publishChoice"
                        checked={publishChoice === 'published'}
                        onChange={() => setPublishChoice('published')}
                      />
                      <Globe size={14} />
                      <span>게시</span>
                    </label>
                    <label className="radio-pill">
                      <input
                        type="radio"
                        name="publishChoice"
                        checked={publishChoice === 'hidden'}
                        onChange={() => setPublishChoice('hidden')}
                      />
                      <EyeOff size={14} />
                      <span>숨김</span>
                    </label>
                  </div>

                  <button type="submit" className="btn-primary">
                    <Plus size={17} /> 기록 저장하기
                  </button>
                </form>

                {hiddenDiaries.length > 0 && (
                  <div className="private-box">
                    <h3 className="section-subheading">
                      <EyeOff size={15} className="icon-pink" />
                      <span>숨김 보관 글 ({hiddenDiaries.length})</span>
                    </h3>
                    <div className="diary-list">
                      {hiddenDiaries.map((item) => (
                        <div key={item.id} className="diary-card private-card">
                          <div className="diary-card-header">
                            <span className="diary-mood">{item.mood}</span>
                            <h3>{item.title}</h3>
                            <span className="status-badge private">숨김</span>
                            <button
                              onClick={() => handleDeleteDiary(item.id)}
                              className="btn-icon-delete"
                              title="글 삭제"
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
                              onClick={() => handleSetPublishStatus(item.id, true)}
                            >
                              <Globe size={13} /> 게시하기
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            <section className="public-feed-section">
              <div className="feed-header-row">
                <h3 className="section-subheading">
                  <Sparkles size={16} className="icon-pink" />
                  <span>게시된 이야기 ({publishedDiaries.length})</span>
                </h3>
              </div>

              {publishedDiaries.length === 0 ? (
                <p className="empty-msg">아직 게시된 이야기가 없어요. 곧 멋진 글이 올라올 거예요 ✨</p>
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
                                onClick={() => handleSetPublishStatus(pub.id, false)}
                                title="숨김으로 전환"
                              >
                                <EyeOff size={13} /> 숨김
                              </button>
                              <button
                                type="button"
                                className="btn-mini-danger"
                                onClick={() => handleDeleteDiary(pub.id)}
                                title="게시글 삭제"
                              >
                                <Trash2 size={13} /> 삭제
                              </button>
                            </div>
                          )}
                        </div>

                        <p className="diary-body">{pub.content}</p>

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
                              placeholder="응원 댓글을 남겨보세요!"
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

        {/* 2. 스터디 탭: 숨김일 때는 숨김 처리, 본인 로그인 시에만 작성/체크/삭제 가능 */}
        {activeTab === 'todo' && (
          <main className="content-section">
            <div className="tab-top-toolbar">
              <h3>
                <CheckSquare size={17} className="icon-pink" />
                <span>스터디 목표</span>
              </h3>
              {isOwnerUnlocked && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => handleToggleTabVisibility('todo')}
                >
                  {tabVisibility.todo ? (
                    <>
                      <EyeOff size={13} /> 숨기기
                    </>
                  ) : (
                    <>
                      <Globe size={13} /> 게시하기
                    </>
                  )}
                </button>
              )}
            </div>

            {!tabVisibility.todo && !isOwnerUnlocked ? (
              <p className="empty-msg">현재 비공개로 숨겨진 공간이에요.</p>
            ) : (
              <>
                {!tabVisibility.todo && isOwnerUnlocked && (
                  <div className="hidden-state-badge">
                    <EyeOff size={13} /> 현재 외부인에게 숨김 처리됨 (나만 보는 중)
                  </div>
                )}

                {isOwnerUnlocked && (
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
                )}

                <ul className="todo-list">
                  {todos.length === 0 ? (
                    <p className="empty-msg">등록된 스터디 할 일이 없어요.</p>
                  ) : (
                    todos.map((todo) => (
                      <li key={todo.id} className={`todo-item ${todo.completed ? 'completed' : ''}`}>
                        <label>
                          <input
                            type="checkbox"
                            checked={todo.completed}
                            onChange={() => handleToggleTodo(todo)}
                            disabled={!isOwnerUnlocked}
                          />
                          <span>{todo.text}</span>
                        </label>
                        {isOwnerUnlocked && (
                          <button
                            onClick={() => handleDeleteTodo(todo.id)}
                            className="btn-icon-delete"
                            aria-label="삭제"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </li>
                    ))
                  )}
                </ul>
              </>
            )}
          </main>
        )}

        {/* 3. 성적표 탭: 숨김일 때는 숨김 처리, 본인 로그인 시에만 작성/과목관리 가능 */}
        {activeTab === 'scores' && (
          <main className="content-section">
            <div className="tab-top-toolbar">
              <h3>
                <BarChart3 size={17} className="icon-pink" />
                <span>성적 기록 & 분석</span>
              </h3>
              {isOwnerUnlocked && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => handleToggleTabVisibility('scores')}
                >
                  {tabVisibility.scores ? (
                    <>
                      <EyeOff size={13} /> 숨기기
                    </>
                  ) : (
                    <>
                      <Globe size={13} /> 게시하기
                    </>
                  )}
                </button>
              )}
            </div>

            {!tabVisibility.scores && !isOwnerUnlocked ? (
              <p className="empty-msg">현재 비공개로 숨겨진 공간이에요.</p>
            ) : (
              <>
                {!tabVisibility.scores && isOwnerUnlocked && (
                  <div className="hidden-state-badge">
                    <EyeOff size={13} /> 현재 외부인에게 숨김 처리됨 (나만 보는 중)
                  </div>
                )}

                {/* 학년별 평균 (중1 ~ 고3) */}
                <section className="grade-avg-section">
                  <h4 className="section-subheading">
                    <GraduationCap size={16} className="icon-pink" />
                    <span>학년별 평균 (중1 ~ 고3)</span>
                  </h4>
                  <div className="grade-avg-grid">
                    {gradeAverages.map((item) => (
                      <div key={item.grade} className="grade-avg-card">
                        <span className="grade-tag">{item.grade}</span>
                        <strong className="grade-score">
                          {item.avg !== null ? `${item.avg}점` : '-'}
                        </strong>
                        <span className="grade-sub-count">
                          {item.examCount > 0 ? `${item.examCount}회 시험` : '기록 없음'}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 과목 추가/삭제 (본인 로그인 시에만 렌더링) */}
                {isOwnerUnlocked && (
                  <section className="subject-manage-box">
                    <div className="subject-manage-header">과목 목록 관리 (추가 / 삭제)</div>
                    <div className="subject-chips-wrap">
                      {subjects.map((subj) => (
                        <span key={subj} className="subject-chip">
                          <span>{subj}</span>
                          <button
                            type="button"
                            className="chip-del-btn"
                            onClick={() => handleDeleteSubject(subj)}
                            title={`${subj} 삭제`}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                    <form onSubmit={handleAddSubject} className="subject-add-form">
                      <input
                        type="text"
                        placeholder="새 과목명 (예: 정보, 제2외국어, 도덕)"
                        value={newSubjectName}
                        onChange={(e) => setNewSubjectName(e.target.value)}
                      />
                      <button type="submit" className="btn-small">
                        <Plus size={14} /> 과목 추가
                      </button>
                    </form>
                  </section>
                )}

                {/* 성적 입력 폼 (본인 로그인 시에만 렌더링 - 외부인 입력창 숨김) */}
                {isOwnerUnlocked && (
                  <form onSubmit={handleSaveScore} className="score-form">
                    <div className="score-form-header">
                      <span className="score-form-title">
                        <BarChart3 size={17} className="icon-pink" />
                        <span>시험 점수 기록</span>
                      </span>
                      <div className="exam-selectors">
                        <select
                          value={selectedGrade}
                          onChange={(e) => setSelectedGrade(e.target.value as GradeKey)}
                        >
                          {GRADES.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                        <select
                          value={selectedSemester}
                          onChange={(e) => setSelectedSemester(e.target.value as SemesterKey)}
                        >
                          {SEMESTERS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <select
                          value={selectedExamType}
                          onChange={(e) => setSelectedExamType(e.target.value as ExamTypeKey)}
                        >
                          {EXAM_TYPES.map((et) => (
                            <option key={et} value={et}>
                              {et}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="subject-inputs-grid">
                      {subjects.map((subj) => (
                        <div key={subj} className="subject-input-item">
                          <span>{subj}</span>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            placeholder="점수"
                            value={subjectScoreInputs[subj] ?? ''}
                            onChange={(e) =>
                              setSubjectScoreInputs((prev) => ({ ...prev, [subj]: e.target.value }))
                            }
                          />
                        </div>
                      ))}
                    </div>

                    <button type="submit" className="btn-primary">
                      <BarChart3 size={16} /> {selectedGrade} {selectedSemester} {selectedExamType}{' '}
                      저장
                    </button>
                  </form>
                )}

                {/* 과목별 시기별 비교: 실제로 입력된 기록만 표시 */}
                <section className="subject-compare-section">
                  <div className="compare-header">
                    <h4 className="section-subheading">
                      <TrendingUp size={16} className="icon-pink" />
                      <span>과목별 시기별 비교</span>
                    </h4>
                    <select
                      className="compare-subject-select"
                      value={compareSubject}
                      onChange={(e) => setCompareSubject(e.target.value)}
                    >
                      {allKnownSubjects.map((subj) => (
                        <option key={subj} value={subj}>
                          {subj}
                        </option>
                      ))}
                    </select>
                  </div>

                  {recordedSubjectHistory.length === 0 ? (
                    <p className="empty-msg">
                      {compareSubject} 과목에 입력된 시험 점수가 아직 없어요.
                    </p>
                  ) : (
                    <div className="timeline-bars-card">
                      {recordedSubjectHistory.map((item) => {
                        const pct = Math.min(100, Math.max(0, item.score));
                        return (
                          <div key={item.id} className="timeline-bar-row">
                            <span className="timeline-label">{item.label}</span>
                            <div className="bar-track">
                              <div className="bar-fill" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="bar-value">{item.score}점</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* 저장된 시험 기록 카드 */}
                <section className="score-list-section">
                  <h4 className="section-subheading">
                    <span>시험별 상세 기록 ({examRecords.length})</span>
                  </h4>
                  <div className="score-list">
                    {sortedExamRecords.length === 0 ? (
                      <p className="empty-msg">등록된 시험 기록이 없어요.</p>
                    ) : (
                      sortedExamRecords.map((exam) => (
                        <div key={exam.id} className="score-card">
                          <div className="score-card-header">
                            <div>
                              <h3>{exam.examName}</h3>
                              <span className="score-avg">평균 {getExamAverage(exam.scores)}점</span>
                            </div>
                            {isOwnerUnlocked && (
                              <button
                                onClick={() => handleDeleteScore(exam.id)}
                                className="btn-icon-delete"
                                aria-label="성적 삭제"
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>

                          <div className="score-bars">
                            {(() => {
                              const scoreEntries = Object.entries(exam.scores || {}).filter(
                                ([, val]) => typeof val === 'number' && !Number.isNaN(val)
                              );
                              const orderedKeys = [
                                ...subjects.filter((s) => scoreEntries.some(([k]) => k === s)),
                                ...scoreEntries.map(([k]) => k).filter((k) => !subjects.includes(k)),
                              ];

                              return orderedKeys.map((subj) => {
                                const numVal = exam.scores[subj];
                                return (
                                  <div key={subj} className="bar-row">
                                    <span className="bar-label">{subj}</span>
                                    <div className="bar-track">
                                      <div className="bar-fill" style={{ width: `${numVal}%` }} />
                                    </div>
                                    <span className="bar-value">{numVal}점</span>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </>
            )}
          </main>
        )}

        {/* 4. 시간표 탭: 숨김일 때는 숨김 처리, 본인 로그인 시에만 수정 버튼 노출 */}
        {activeTab === 'timetable' && (
          <main className="content-section">
            <div className="timetable-header">
              <h3>
                <CalendarDays size={17} className="icon-pink" />
                <span>우리 반 주간 시간표</span>
              </h3>
              {isOwnerUnlocked && (
                <div className="owner-post-controls">
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => handleToggleTabVisibility('timetable')}
                  >
                    {tabVisibility.timetable ? (
                      <>
                        <EyeOff size={13} /> 숨기기
                      </>
                    ) : (
                      <>
                        <Globe size={13} /> 게시하기
                      </>
                    )}
                  </button>

                  {isEditingTimetable ? (
                    <button onClick={handleSaveTimetable} className="btn-small">
                      <Check size={14} /> 저장 완료
                    </button>
                  ) : (
                    <button onClick={handleStartEditTimetable} className="btn-outline">
                      <Pencil size={13} /> 시간표 수정
                    </button>
                  )}
                </div>
              )}
            </div>

            {!tabVisibility.timetable && !isOwnerUnlocked ? (
              <p className="empty-msg">현재 비공개로 숨겨진 공간이에요.</p>
            ) : (
              <>
                {!tabVisibility.timetable && isOwnerUnlocked && (
                  <div className="hidden-state-badge">
                    <EyeOff size={13} /> 현재 외부인에게 숨김 처리됨 (나만 보는 중)
                  </div>
                )}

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
                              {isEditingTimetable && isOwnerUnlocked ? (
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
              </>
            )}
          </main>
        )}
      </div>
    </div>
  );
}