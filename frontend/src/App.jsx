import { useState } from 'react'
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { AnimatePresence } from 'motion/react'
import { MotionPage } from './components/motion/MotionPrimitives.jsx'
import { Toaster } from 'react-hot-toast'
import { SessionProvider } from './context/SessionContext.jsx'
import { Sidebar, Topbar } from './components/AppShell.jsx'
import MobileNav from './components/MobileNav.jsx'
import HomePage from './pages/HomePage.jsx'
import ChatPage from './pages/ChatPage.jsx'
import CareersPage from './pages/CareersPage.jsx'
import RoadmapsPage from './pages/RoadmapsPage.jsx'
import AboutPage from './pages/AboutPage.jsx'
import ResumePage from './pages/ResumePage.jsx'
import ResumeBuilderPage from './pages/ResumeBuilderPage.jsx'
import DocEditorPage from './pages/DocCorrectorPage.jsx'
import InterviewPage from './pages/InterviewPage.jsx'
import HistoryPage from './pages/HistoryPage.jsx'
import MoltenLoader from './components/molten/MoltenLoader.jsx'

function AnimatedRoutes() {
    const location = useLocation()
    return (
        <AnimatePresence mode="wait">
            <Routes location={location} key={location.pathname}>
                <Route path="/" element={<MotionPage><HomePage /></MotionPage>} />
                <Route path="/chat" element={<MotionPage className="h-full"><ChatPage /></MotionPage>} />
                <Route path="/resume" element={<MotionPage><ResumePage /></MotionPage>} />
                <Route path="/resume/build" element={<MotionPage><ResumeBuilderPage /></MotionPage>} />
                <Route path="/doc-editor" element={<MotionPage><DocEditorPage /></MotionPage>} />
                <Route path="/doc-corrector" element={<MotionPage><DocEditorPage /></MotionPage>} />
                <Route path="/interview" element={<MotionPage><InterviewPage /></MotionPage>} />
                <Route path="/history" element={<MotionPage><HistoryPage /></MotionPage>} />
                <Route path="/careers" element={<MotionPage><CareersPage /></MotionPage>} />
                <Route path="/roadmaps" element={<MotionPage><RoadmapsPage /></MotionPage>} />
                <Route path="/about" element={<MotionPage><AboutPage /></MotionPage>} />
            </Routes>
        </AnimatePresence>
    )
}

export default function App() {
    const [loaded, setLoaded] = useState(false)
    return (
        <SessionProvider>
            <BrowserRouter>
                {!loaded && <MoltenLoader onDone={() => setLoaded(true)} />}
                <div className="bg-orb bg-orb-1" />
                <div className="bg-orb bg-orb-2" />
                <div className="bg-orb bg-orb-3" />

                <div className="app-shell relative z-10 h-dvh flex gap-3 p-3">
                    <Sidebar />
                    <div className="app-shell-col flex-1 flex flex-col gap-3 min-w-0">
                        <Topbar />
                        <main className="flex-1 rounded-[26px] bg-[color:var(--bg-secondary)] border border-[color:var(--border-subtle)] overflow-y-auto overflow-x-hidden">
                            <AnimatedRoutes />
                            <MobileNav />
                        </main>
                    </div>
                </div>

                <Toaster
                    position="bottom-right"
                    toastOptions={{
                        style: {
                            background: 'var(--bg-card)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '12px',
                            fontFamily: "'Inter Tight', sans-serif",
                            fontSize: '0.88rem',
                            boxShadow: 'var(--shadow-md)'
                        },
                    }}
                />
            </BrowserRouter>
        </SessionProvider>
    )
}
