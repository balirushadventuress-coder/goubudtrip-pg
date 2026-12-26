import React, { useState, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { Footer } from './components/Footer';
import { LanguageSelector } from './components/LanguageSelector';
import { CatalogProvider, useCatalog } from './context/CatalogContext';
import { Language } from './types';

// Code-split secondary routes to shrink initial mobile JavaScript bundle
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const PackagesPage = lazy(() => import('./pages/PackagesPage').then((m) => ({ default: m.PackagesPage })));
const CarCharterPage = lazy(() => import('./pages/CarCharterPage').then((m) => ({ default: m.CarCharterPage })));
const PackageDetailPage = lazy(() => import('./pages/PackageDetailPage').then((m) => ({ default: m.PackageDetailPage })));
const GalleryPage = lazy(() => import('./pages/GalleryPage').then((m) => ({ default: m.GalleryPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })));
const ArticlesPage = lazy(() => import('./pages/ArticlesPage').then((m) => ({ default: m.ArticlesPage })));
const ArticleDetailPage = lazy(() => import('./pages/ArticleDetailPage').then((m) => ({ default: m.ArticleDetailPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));

function AppShell() {
  const { tours } = useCatalog();
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  const [currentLanguage, setCurrentLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('gedebalitrip_lang');
      return saved === 'id' || saved === 'en' ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  const handleLanguageChange = (lang: Language) => {
    setCurrentLanguage(lang);
    try {
      localStorage.setItem('gedebalitrip_lang', lang);
    } catch {}
  };

  if (isAdminRoute) {
    return (
      <Suspense fallback={null}>
        <Routes>
          <Route path="/admin/*" element={<AdminPage />} />
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-white text-neutral-900 font-sans selection:bg-amber-400 selection:text-neutral-950 flex flex-col justify-between">
      {/* Main Routed Content */}
      <main className="w-full flex-1">
        <Suspense fallback={null}>
          <Routes>
            <Route
              path="/"
              element={
                <HomePage
                  currentLanguage={currentLanguage}
                  packages={tours}
                  onSelectPackage={() => {}}
                />
              }
            />
            <Route
              path="/tentang-kami"
              element={
                <AboutPage
                  currentLanguage={currentLanguage}
                  packages={tours}
                  onSelectPackage={() => {}}
                />
              }
            />
            <Route
              path="/paket"
              element={
                <PackagesPage
                  currentLanguage={currentLanguage}
                  packages={tours}
                />
              }
            />
            <Route
              path="/sewa-mobil"
              element={
                <CarCharterPage
                  currentLanguage={currentLanguage}
                  packages={tours}
                />
              }
            />
            <Route
              path="/paket/:id"
              element={
                <PackageDetailPage
                  currentLanguage={currentLanguage}
                  packages={tours}
                />
              }
            />
            <Route
              path="/dokumentasi"
              element={
                <GalleryPage
                  currentLanguage={currentLanguage}
                  packages={tours}
                  onSelectPackage={() => {}}
                />
              }
            />
            <Route
              path="/hubungi-kami"
              element={
                <ContactPage
                  currentLanguage={currentLanguage}
                  packages={tours}
                  onSelectPackage={() => {}}
                />
              }
            />
            <Route
              path="/artikel"
              element={
                <ArticlesPage
                  currentLanguage={currentLanguage}
                  packages={tours}
                />
              }
            />
            <Route
              path="/artikel/:id"
              element={
                <ArticleDetailPage
                  currentLanguage={currentLanguage}
                  packages={tours}
                />
              }
            />
            {/* Fallback to home */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>

      {/* Universal Footer with links */}
      <Footer currentLanguage={currentLanguage} />

      {/* Global Floating Language Selector */}
      <LanguageSelector
        currentLanguage={currentLanguage}
        onLanguageChange={handleLanguageChange}
      />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <CatalogProvider>
        <AppShell />
      </CatalogProvider>
    </BrowserRouter>
  );
}
