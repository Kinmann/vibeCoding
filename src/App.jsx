import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Library, 
  User, 
  Search, 
  ChevronRight, 
  Star,
  Activity,
  LogOut,
  ChevronLeft,
  Settings,
  Shield,
  FileText,
  Camera,
  MapPin,
  Tag
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  RadarChart, 
  PolarGrid, 
  PolarAngleAxis, 
  Radar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip
} from 'recharts';
import { db, auth, googleProvider } from './firebase';
import { 
  collection, 
  addDoc, 
  query, 
  where, 
  onSnapshot,
  orderBy,
  serverTimestamp,
  doc,
  getDocs,
  deleteDoc,
  writeBatch,
  updateDoc,
  deleteField
} from 'firebase/firestore';
import { 
  signInWithPopup, 
  onAuthStateChanged, 
  signOut 
} from 'firebase/auth';
import './App.css';

// Mock Data for initial view
const MOCK_NOTES = [
  { id: 1, name: 'Macallan 12Y Sherry Oak', type: 'Whiskey', aroma: 8, taste: 7, body: 6, finish: 7, sweet: 4, date: '2025-11-27' },
  { id: 2, name: 'Laphroaig 10Y', type: 'Whiskey', aroma: 9, taste: 8, body: 7, finish: 9, sweet: 2, date: '2025-11-20' },
];

function App() {
  const [isSplash, setIsSplash] = useState(true);
  const [activeTab, setActiveTab] = useState('home');
  const [user, setUser] = useState(null);
  const [notes, setNotes] = useState([]);
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [selectedNote, setSelectedNote] = useState(null);
  const [librarySubTab, setLibrarySubTab] = useState('notes'); // 'notes' or 'collection'
  const [collectionData, setCollectionData] = useState([]);
  const [categoryList, setCategoryList] = useState([]);
  const [locationList, setLocationList] = useState([]);

  // Fetch lookup data (Categories & Locations)
  useEffect(() => {
    const unsubCat = onSnapshot(collection(db, 'categories'), (snapshot) => {
      setCategoryList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    const unsubLoc = onSnapshot(collection(db, 'locations'), (snapshot) => {
      setLocationList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => { unsubCat(); unsubLoc(); };
  }, []);

  // Fetch alcohol museum collection and Join data
  useEffect(() => {
    const q = query(collection(db, 'spirits'), orderBy('name', 'asc'));

    // Set up real-time listener
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const spirits = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setCollectionData(spirits);
    });

    const migrateSpiritsToNormalized = async () => {
      console.log("Starting data migration to hierarchical schema...");
      const spiritsSnap = await getDocs(collection(db, 'spirits'));
      const categoriesSnap = await getDocs(collection(db, 'categories'));
      const locationsSnap = await getDocs(collection(db, 'locations'));
      
      let cats = categoriesSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      let locs = locationsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      for (const sDoc of spiritsSnap.docs) {
        const data = sDoc.data();
        let update = {};
        
        if (data.category && typeof data.category === 'object') {
          const { main, sub, tertiary } = data.category;
          let mId = cats.find(c => c.level === 'main' && c.name === main)?.id;
          if (!mId) {
            const r = await addDoc(collection(db, 'categories'), { name: main, level: 'main' });
            mId = r.id; cats.push({ id: mId, name: main, level: 'main' });
          }
          let sId = cats.find(c => c.level === 'sub' && c.name === sub && c.parentId === mId)?.id;
          if (!sId) {
            const r = await addDoc(collection(db, 'categories'), { name: sub, level: 'sub', parentId: mId });
            sId = r.id; cats.push({ id: sId, name: sub, level: 'sub', parentId: mId });
          }
          let tId = cats.find(c => c.level === 'tertiary' && c.name === tertiary && c.parentId === sId)?.id;
          if (!tId) {
            const r = await addDoc(collection(db, 'categories'), { name: tertiary, level: 'tertiary', parentId: sId });
            tId = r.id; cats.push({ id: tId, name: tertiary, level: 'tertiary', parentId: sId });
          }
          update.categoryId = tId;
          update.category = deleteField();
        }

        if (data.location && typeof data.location === 'object') {
          const { country, region } = data.location;
          let cId = locs.find(l => l.level === 'country' && l.name === country)?.id;
          if (!cId) {
            const r = await addDoc(collection(db, 'locations'), { name: country, level: 'country' });
            cId = r.id; locs.push({ id: cId, name: country, level: 'country' });
          }
          let rId = locs.find(l => l.level === 'region' && l.name === region && l.parentId === cId)?.id;
          if (!rId) {
            const r = await addDoc(collection(db, 'locations'), { name: region, level: 'region', parentId: cId });
            rId = r.id; locs.push({ id: rId, name: region, level: 'region', parentId: cId });
          }
          update.locationId = rId;
          update.location = deleteField();
        }

        if (Object.keys(update).length > 0) {
          await updateDoc(sDoc.ref, update);
        }
      }
      console.log("Migration complete.");
    };

    const seedInitialData = async () => {
      console.log("Seeding initial hierarchical data...");
      const whiskeyMain = await addDoc(collection(db, 'categories'), { name: '위스키', level: 'main' });
      const scotchSub = await addDoc(collection(db, 'categories'), { name: '스카치', level: 'sub', parentId: whiskeyMain.id });
      const singleMaltTertiary = await addDoc(collection(db, 'categories'), { name: '싱글몰트', level: 'tertiary', parentId: scotchSub.id });
      const blendedSub = await addDoc(collection(db, 'categories'), { name: '블렌디드', level: 'sub', parentId: whiskeyMain.id });
      const japaneseTertiary = await addDoc(collection(db, 'categories'), { name: '재패니즈', level: 'tertiary', parentId: blendedSub.id });

      const wineMain = await addDoc(collection(db, 'categories'), { name: '와인', level: 'main' });
      const redSub = await addDoc(collection(db, 'categories'), { name: '레드', level: 'sub', parentId: wineMain.id });
      const bordeauxTertiary = await addDoc(collection(db, 'categories'), { name: '보르도 블렌드', level: 'tertiary', parentId: redSub.id });

      const scotlandLoc = await addDoc(collection(db, 'locations'), { name: '스코틀랜드', level: 'country' });
      const speysideLoc = await addDoc(collection(db, 'locations'), { name: '스페이사이드', level: 'region', parentId: scotlandLoc.id });
      const usaLoc = await addDoc(collection(db, 'locations'), { name: '미국', level: 'country' });
      const napaLoc = await addDoc(collection(db, 'locations'), { name: '나파 밸리', level: 'region', parentId: usaLoc.id });
      const japanLoc = await addDoc(collection(db, 'locations'), { name: '일본', level: 'country' });
      const yamanashiLoc = await addDoc(collection(db, 'locations'), { name: '야마나시', level: 'region', parentId: japanLoc.id });

      const spirits = [
        {
          name: 'Macallan 12Y Sherry Oak', categoryId: singleMaltTertiary.id, locationId: speysideLoc.id,
          abv: 40, volume: 700, image: 'https://images.unsplash.com/photo-1599490659223-930b447ffad6?w=600&auto=format&fit=crop',
          description: '쉐리 오크통에서 숙성된 깊고 풍부한 과일 향과 스파이스가 일품인 싱글 몰트 위스키.',
          aroma: 9, taste: 8, body: 8, finish: 7, sweetness: 4
        },
        {
          name: 'Balvenie 12Y DoubleWood', categoryId: singleMaltTertiary.id, locationId: speysideLoc.id,
          abv: 40, volume: 700, image: 'https://images.unsplash.com/photo-1582819509237-d5b75f20ff7c?w=600&auto=format&fit=crop',
          description: '전통적인 오크통과 쉐리 오크통에서 숙성되어 부드러운 꿀 향과 바닐라 힌트가 특징.',
          aroma: 8, taste: 9, body: 7, finish: 8, sweetness: 5
        },
        {
          name: 'Opus One 2019', categoryId: bordeauxTertiary.id, locationId: napaLoc.id,
          abv: 14.5, volume: 750, image: 'https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=600&auto=format&fit=crop',
          description: '나파 밸리의 아이코닉한 보르도 블렌드. 벨벳 같은 타닌과 층층이 쌓인 복합미.',
          aroma: 9, taste: 9, body: 9, finish: 9, sweetness: 2
        },
        {
          name: 'Hibiki Japanese Harmony', categoryId: japaneseTertiary.id, locationId: yamanashiLoc.id,
          abv: 43, volume: 700, image: 'https://images.unsplash.com/photo-1614313511387-1436a7484ff3?w=600&auto=format&fit=crop',
          description: '일본의 사계를 담은 블렌디드 위스키. 정교하고 세련된 꽃 향과 꿀의 달콤함.',
          aroma: 8, taste: 8, body: 7, finish: 8, sweetness: 6
        }
      ];
      for (const s of spirits) { await addDoc(collection(db, 'spirits'), s); }
      console.log("Seeding complete.");
    };

    const runInit = async () => {
      const spiritsSnap = await getDocs(collection(db, 'spirits'));
      if (spiritsSnap.empty) {
        await seedInitialData();
      } else if (spiritsSnap.docs.some(d => d.data().category && typeof d.data().category === 'object')) {
        await migrateSpiritsToNormalized();
      }
    };
    runInit();

    return () => unsubscribe();
  }, [categoryList, locationList]);

  // Helper to resolve hierarchy path
  const resolveCategory = (leafId) => {
    if (!leafId || categoryList.length === 0) return null;
    const tertiary = categoryList.find(c => c.id === leafId);
    if (!tertiary) return null;
    const sub = categoryList.find(c => c.id === tertiary.parentId);
    const main = sub ? categoryList.find(c => c.id === sub.parentId) : null;
    return {
      main: main?.name || '',
      sub: sub?.name || '',
      tertiary: tertiary.name
    };
  };

  const resolveLocation = (leafId) => {
    if (!leafId || locationList.length === 0) return null;
    const region = locationList.find(l => l.id === leafId);
    if (!region) return { country: '', region: '' };
    const country = locationList.find(l => l.id === region.parentId);
    return {
      country: country?.name || region.name, // Fallback if it's already a country doc
      region: country ? region.name : ''
    };
  };

  const enrichedCollection = collectionData.map(item => ({
    ...item,
    category: resolveCategory(item.categoryId),
    location: resolveLocation(item.locationId) || item.location // Fallback for user notes or mixed data
  }));

  const [formData, setFormData] = useState({
    name: '',
    type: 'Whiskey',
    aroma: 5,
    taste: 5,
    body: 5,
    finish: 5,
    sweet: 5,
    location: '',
    method: 'Neat',
    tags: ''
  });

  // Handle Authentication State
  useEffect(() => {
    const splashTimer = setTimeout(() => setIsSplash(false), 2000);

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser && !isSplash) {
        setShowLogin(true);
      } else {
        setShowLogin(false);
      }
    });

    return () => {
      clearTimeout(splashTimer);
      unsubscribe();
    };
  }, [isSplash]);

  // Sync Firestore Notes for Logged-in User
  useEffect(() => {
    if (!user) {
      setNotes([]);
      return;
    }

    const q = query(
      collection(db, 'notes'),
      where('uid', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedNotes = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setNotes(fetchedNotes);
    }, (error) => {
      console.error("Notes sync error:", error);
      if (error.code === 'permission-denied') {
        // Maybe it needs an index or actual auth issue
        console.warn("Please check if the composite index is created or if the rules are correct.");
      }
    });

    return () => unsubscribe();
  }, [user]);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login failed:", error);
      alert("로그인 중 오류가 발생했습니다.");
    }
  };

  const handleLogout = () => {
    if (window.confirm("로그아웃 하시겠습니까?")) {
      signOut(auth);
    }
  };

  const handleSave = async () => {
    if (!formData.name) return alert('주류 명칭을 입력해주세요.');
    if (!user) return alert('로그인이 필요합니다.');

    try {
      const newNote = {
        ...formData,
        uid: user.uid,
        date: new Date().toISOString().split('T')[0],
        createdAt: serverTimestamp()
      };

      await addDoc(collection(db, 'notes'), newNote);
      setShowNoteForm(false);
      setFormData({
        name: '',
        type: 'Whiskey',
        aroma: 5,
        taste: 5,
        body: 5,
        finish: 5,
        sweet: 5,
        location: '',
        method: 'Neat',
        tags: ''
      });
    } catch (error) {
      console.error("Save failed:", error);
      alert("데이터 저장 중 오류가 발생했습니다.");
    }
  };

  // Derived DNA data from all notes
  const calculateAverage = (key) => {
    if (notes.length === 0) return 0;
    return (notes.reduce((sum, note) => sum + (Number(note[key]) || 0), 0) / notes.length).toFixed(1);
  };

  const dnaData = [
    { subject: 'Aroma', A: Number(calculateAverage('aroma')) },
    { subject: 'Taste', A: Number(calculateAverage('taste')) },
    { subject: 'Body', A: Number(calculateAverage('body')) },
    { subject: 'Finish', A: Number(calculateAverage('finish')) },
    { subject: 'Sweet', A: Number(calculateAverage('sweet')) },
  ];

  if (isSplash) {
    return (
      <div className="splash-screen">
        <div className="splash-content animate-fade">
          <div className="splash-logo-circle">
            <h1 className="logo-large">一</h1>
          </div>
          <h2>한 잔의 스토리</h2>
          <p>나만의 취향 DNA 기록</p>
        </div>
      </div>
    );
  }

  if (showLogin) {
    return (
      <div className="login-screen animate-fade">
        <div className="login-card glass-card">
          <div className="login-header">
            <h1 className="logo-large">一</h1>
            <h2>기록을 시작할까요?</h2>
            <p>로그인하여 나만의 취향 DNA를 영구 보관하세요.</p>
          </div>
          <button className="google-login-btn glass" onClick={handleLogin}>
            <span className="google-icon">G</span>
            구글로 시작하기
          </button>
          <button className="skip-btn" onClick={() => setShowLogin(false)}>로그인 없이 둘러보기</button>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      {/* Header */}
      <header className="header glass">
        <h1 className="logo">한 잔의 스토리</h1>
        <div className="header-actions">
          <Search size={20} color="var(--text-secondary)" />
        </div>
      </header>

      {/* Main Content Area */}
      <main className="content">
        {activeTab === 'home' && (
          <div className="tab-home animate-fade">
            <section className="dna-section glass-card">
              <div className="section-header">
                <Activity size={18} color="var(--accent-primary)" />
                <h2>나의 취향 DNA</h2>
              </div>
              <div className="radar-container">
                <ResponsiveContainer width="100%" height={240}>
                  <RadarChart cx="50%" cy="50%" outerRadius="80%" data={dnaData}>
                    <PolarGrid stroke="var(--border-color)" />
                    <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                    <Radar
                      name="User"
                      dataKey="A"
                      stroke="var(--accent-primary)"
                      fill="var(--accent-primary)"
                      fillOpacity={0.4}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
              <p className="dna-insight">"전문 기록가" 성향이 강하시네요. <br/> 최근 쉐리 캐스크 숙성 위스키에 집중하고 계십니다.</p>
            </section>

            <section className="recent-notes">
              <div className="section-header-flex">
                <h2>최근 기록</h2>
                <span className="view-all" onClick={() => setActiveTab('library')}>모두 보기 <ChevronRight size={14} /></span>
              </div>
              <div className="note-list">
                {notes.map(note => (
                  <div key={note.id} className="note-item glass" onClick={() => setSelectedNote(note)}>
                    <div className="note-info">
                      <h3>{note.name}</h3>
                      <p>{note.type} • {note.date}</p>
                    </div>
                    <div className="note-score">
                      <Star size={14} fill="var(--accent-primary)" color="var(--accent-primary)" />
                      <span>{((note.aroma + note.taste + note.body) / 3).toFixed(1)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'library' && (
          <div className="tab-library animate-fade">
            <div className="section-header">
              <Library size={18} color="var(--accent-primary)" />
              <h2>라이브러리</h2>
            </div>

            <div className="sub-tab-nav glass">
              <button 
                className={`sub-tab-item ${librarySubTab === 'notes' ? 'active' : ''}`}
                onClick={() => setLibrarySubTab('notes')}
              >
                나의 기록
              </button>
              <button 
                className={`sub-tab-item ${librarySubTab === 'collection' ? 'active' : ''}`}
                onClick={() => setLibrarySubTab('collection')}
              >
                주류 도감
              </button>
            </div>

            <div className="search-bar glass">
              <Search size={18} color="var(--text-muted)" />
              <input type="text" placeholder="기록 검색..." className="search-input" />
            </div>

            <div className="note-list">
              {librarySubTab === 'notes' ? (
                notes.length > 0 ? notes.map(note => (
                  <div key={note.id} className="note-record glass-card" onClick={() => setSelectedNote(note)}>
                    <div className="note-main">
                      <h3>{note.name}</h3>
                      <p>{note.type} • {note.date}</p>
                    </div>
                    <div className="note-stats">
                      <div className="stat"><span>A</span> {note.aroma}</div>
                      <div className="stat"><span>T</span> {note.taste}</div>
                      <div className="stat"><span>B</span> {note.body}</div>
                    </div>
                  </div>
                )) : (
                  <div className="empty-state">
                    <p>아직 기록이 없습니다. <br/> 첫 번째 테이스팅 노트를 작성해보세요!</p>
                  </div>
                )
              ) : (
                <div className="collection-grid">
                  {enrichedCollection.length > 0 ? enrichedCollection.map(item => (
                    <div key={item.id} className="collection-card glass-card" onClick={() => setSelectedNote(item)}>
                      <div className="col-img" style={{ backgroundImage: `url(${item.image})` }}></div>
                      <div className="col-info">
                        <h3>{item.name}</h3>
                        <p className="col-category">
                          {(item.category?.sub || item.type)} • {(item.category?.tertiary || '')}
                        </p>
                        <div className="col-meta">
                          {item.location?.country} • {item.abv}%
                        </div>
                      </div>
                    </div>
                  )) : (
                    <div className="empty-state"><p>도감을 불러오는 중...</p></div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'dna' && (
          <div className="tab-dna animate-fade">
            <div className="section-header">
              <Activity size={18} color="var(--accent-primary)" />
              <h2>상세 취향 DNA</h2>
            </div>
            <div className="dna-detail-card glass-card">
              <div className="radar-container large">
                <ResponsiveContainer width="100%" height={300}>
                  <RadarChart cx="50%" cy="50%" outerRadius="80%" data={dnaData}>
                    <PolarGrid stroke="var(--border-color)" />
                    <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-secondary)', fontSize: 13 }} />
                    <Radar
                      name="User"
                      dataKey="A"
                      stroke="var(--accent-primary)"
                      fill="var(--accent-primary)"
                      fillOpacity={0.5}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
              <div className="dna-stats-grid">
                {dnaData.map(d => (
                  <div key={d.subject} className="dna-stat-item">
                    <span className="label">{d.subject}</span>
                    <span className="value">{d.A}</span>
                  </div>
                ))}
              </div>
            </div>
            <section className="recommendation-section">
              <h3>취향 저격 추천</h3>
              <div className="horizontal-scroll">
                {[1, 2, 3].map(i => (
                  <div key={i} className="rec-card glass">
                    <div className="rec-img"></div>
                    <h4>추천 주류 {i}</h4>
                    <p>당신의 취향과 98% 일치</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'mypage' && (
          <div className="tab-mypage animate-fade">
            <div className="profile-section">
              <div className="avatar glass">
                <User size={40} />
              </div>
              <div className="profile-info">
                <h3>테이스팅 마스터</h3>
                <p>whisky_lover@example.com</p>
              </div>
              <button className="edit-profile-btn glass">편집</button>
            </div>
            
            <div className="settings-list">
              <div className="settings-group">
                <h4>애플리케이션 설정</h4>
                <div className="settings-item glass">
                  <Settings size={18} />
                  <span>앱 설정</span>
                  <ChevronRight size={16} />
                </div>
                <div className="settings-item glass">
                  <Shield size={18} />
                  <span>약관 및 정책</span>
                  <ChevronRight size={16} />
                </div>
              </div>
              
              <div className="settings-group">
                <h4>계정</h4>
                <div className="settings-item glass logout" onClick={handleLogout}>
                  <LogOut size={18} />
                  <span>로그아웃</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className="bottom-nav glass">
        <button 
          className={`nav-item ${activeTab === 'home' ? 'active' : ''}`} 
          onClick={() => setActiveTab('home')}
        >
          <Activity size={24} />
          <span>Home</span>
        </button>
        <button 
          className={`nav-item ${activeTab === 'library' ? 'active' : ''}`}
          onClick={() => setActiveTab('library')}
        >
          <Library size={24} />
          <span>Library</span>
        </button>
        <button 
          className="nav-item-special"
          onClick={() => setShowNoteForm(true)}
        >
          <div className="plus-circle">
            <Plus size={32} color="white" />
          </div>
        </button>
        <button 
          className={`nav-item ${activeTab === 'dna' ? 'active' : ''}`}
          onClick={() => setActiveTab('dna')}
        >
          <Activity size={24} className="rotate-icon" />
          <span>DNA</span>
        </button>
        <button 
          className={`nav-item ${activeTab === 'mypage' ? 'active' : ''}`}
          onClick={() => setActiveTab('mypage')}
        >
          <User size={24} />
          <span>My</span>
        </button>
      </nav>

      {/* Note Creation Modal Simulator */}
      {showNoteForm && (
        <div className="modal-overlay">
          <div className="modal-content animate-fade">
            <div className="modal-header">
              <button onClick={() => setShowNoteForm(false)} className="back-btn"><ChevronLeft /></button>
              <h2>새로운 기록</h2>
              <button className="save-btn" onClick={handleSave}>저장</button>
            </div>
            <div className="scroll-content">
              <div className="form-group">
                <label>주류 명칭</label>
                <input 
                  type="text" 
                  placeholder="예: 맥캘란 12년" 
                  className="glass-input" 
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                />
              </div>
              <div className="form-group">
                <label>카테고리</label>
                <div className="tag-flex">
                  {['Whiskey', 'Wine', 'Gin', 'Etc'].map(cat => (
                    <span 
                      key={cat}
                      className={`tag ${formData.type === cat ? 'active' : ''}`}
                      onClick={() => setFormData({...formData, type: cat})}
                    >
                      {cat === 'Whiskey' ? '위스키' : cat === 'Wine' ? '와인' : cat === 'Gin' ? '진' : '기타'}
                    </span>
                  ))}
                </div>
              </div>

              {[
                { label: '향 (Aroma)', key: 'aroma' },
                { label: '맛 (Taste)', key: 'taste' },
                { label: '바디감 (Body)', key: 'body' },
                { label: '여운 (Finish)', key: 'finish' },
                { label: '당도 (Sweet)', key: 'sweet' }
              ].map(item => (
                <div className="slider-group" key={item.key}>
                  <div className="slider-header">
                    <span>{item.label}</span>
                    <span>{formData[item.key]}</span>
                  </div>
                  <input 
                    type="range" 
                    min="1" 
                    max="10" 
                    value={formData[item.key]} 
                    className="premium-range" 
                    onChange={(e) => setFormData({...formData, [item.key]: Number(e.target.value)})}
                  />
                </div>
              ))}

              <div className="form-divider">기타 정보</div>

              <div className="form-group">
                <label><Camera size={16} /> 사진 추가</label>
                <div className="photo-upload glass">
                  <span>사진을 선택하세요</span>
                </div>
              </div>

              <div className="form-group">
                <label><MapPin size={16} /> 장소</label>
                <input 
                  type="text" 
                  placeholder="예: 청담동 위스키 바" 
                  className="glass-input" 
                  value={formData.location}
                  onChange={(e) => setFormData({...formData, location: e.target.value})}
                />
              </div>

              <div className="form-group">
                <label><Activity size={16} /> 테이스팅 방식</label>
                <div className="tag-flex">
                  {['Neat', 'On the Rock', 'Highball', 'Cocktail'].map(m => (
                    <span 
                      key={m}
                      className={`tag ${formData.method === m ? 'active' : ''}`}
                      onClick={() => setFormData({...formData, method: m})}
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label><Tag size={16} /> 태그 (콤마로 구분)</label>
                <input 
                  type="text" 
                  placeholder="예: 과일향, 스모키, 입문용" 
                  className="glass-input" 
                  value={formData.tags}
                  onChange={(e) => setFormData({...formData, tags: e.target.value})}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Alcohol Detail Modal */}
      {selectedNote && (
        <div className="modal-overlay">
          <div className="modal-content animate-fade">
            <div className="modal-header">
              <button onClick={() => setSelectedNote(null)} className="back-btn"><ChevronLeft /></button>
              <h2>주류 상세 정보</h2>
              <button className="delete-btn" onClick={() => {
                if(window.confirm('기록을 삭제하시겠습니까?')) {
                  setNotes(notes.filter(n => n.id !== selectedNote.id));
                  setSelectedNote(null);
                }
              }}>삭제</button>
            </div>
            <div className="scroll-content">
              <div className="detail-hero">
                {selectedNote.image ? (
                  <div className="detail-img-box glass" style={{ backgroundImage: `url(${selectedNote.image})` }}></div>
                ) : (
                  <div className="detail-img-placeholder glass">
                    <Activity size={48} color="var(--accent-primary)" opacity={0.3} />
                  </div>
                )}
                <div className="detail-title-block">
                  <div className="detail-category-path">
                    {selectedNote.category && typeof selectedNote.category === 'object' ? (
                      <>
                        <span>{String(selectedNote.category.main || '주류')}</span>
                        <ChevronRight size={12} />
                        <span>{String(selectedNote.category.sub || '')}</span>
                        <ChevronRight size={12} />
                        <span className="current">{String(selectedNote.category.tertiary || '')}</span>
                      </>
                    ) : (
                      <span className="tag">{String(selectedNote.type || 'Etc')}</span>
                    )}
                  </div>
                  <h1>{selectedNote.name}</h1>
                  <div className="detail-badges">
                    {selectedNote.location && typeof selectedNote.location === 'object' && selectedNote.location.country && (
                      <span className="badge glass">
                        {String(selectedNote.location.country)} 
                        {selectedNote.location.region ? ` > ${selectedNote.location.region}` : ''}
                      </span>
                    )}
                    {selectedNote.abv && <span className="badge glass">{Number(selectedNote.abv)}%</span>}
                    {selectedNote.volume && <span className="badge glass">{Number(selectedNote.volume)}ml</span>}
                    {(!selectedNote.category && selectedNote.date) && <span className="detail-date">{String(selectedNote.date)} 기록됨</span>}
                  </div>
                </div>
              </div>

              <div className="detail-dna-section glass-card">
                <h3>테이스팅 결과</h3>
                <div className="detail-stats-grid">
                  {[
                    { label: 'Aroma', val: selectedNote.aroma },
                    { label: 'Taste', val: selectedNote.taste },
                    { label: 'Body', val: selectedNote.body },
                    { label: 'Finish', val: selectedNote.finish || selectedNote.finishVal || '-' },
                    { label: 'Sweet', val: selectedNote.sweet || selectedNote.sweetness || '-' }
                  ].map(s => (
                    <div key={s.label} className="detail-stat">
                      <span className="label">{s.label}</span>
                      <span className="value">{s.val}</span>
                    </div>
                  ))}
                </div>
              </div>

              {selectedNote.tags && typeof selectedNote.tags === 'string' && (
                <div className="detail-section">
                  <h4>태그</h4>
                  <div className="tag-flex">
                    {selectedNote.tags.split(',').map(tag => (
                      <span key={tag} className="tag">{tag.trim()}</span>
                    ))}
                  </div>
                </div>
              )}

              {typeof selectedNote.location === 'string' && selectedNote.location !== '' && (
                <div className="detail-section">
                  <h4>장소</h4>
                  <div className="location-info glass">
                    <MapPin size={16} />
                    <span>{selectedNote.location}</span>
                  </div>
                </div>
              )}

              <div className="detail-section placeholder-text">
                <h4>커뮤니티 리뷰 (준비 중)</h4>
                <p>다른 사용자들은 이 주류에 대해 평균 8.5점을 주었습니다.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
