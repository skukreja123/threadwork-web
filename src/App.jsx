/*
  The site: the header, the page for the address, and the footer.
  Each address (route) below opens one page from src/pages.
*/
import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import Home from '@/pages/home/HomePage';
import Header from '@/components/layout/Header';
import AuthPage from '@/pages/AuthPage';
import About from '@/pages/AboutPage';
import Designs from '@/pages/designs/DesignsPage';
import HowItWorks from '@/pages/HowItWorksPage';
import OpenDesignPage from '@/pages/OpenDesignPage';
import ProPage from '@/pages/pro/ProPage';
import FoundingPage from '@/pages/founding/FoundingPage';
import PaymentSoonPage from '@/pages/PaymentSoonPage';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';
// the studio and the admin portal carry three.js and the photo tools: they load only when someone opens them
const Studio = lazy(() => import('@/pages/studio/StudioPage'));
const Admin = lazy(() => import('@/pages/admin/AdminPage'));
const Loading = () => (
  <main className="page-loading" aria-busy="true">
    <p>Loading…</p>
  </main>
);
export default function App() {
  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route
          path="/design/:id"
          element={
            <Suspense fallback={<Loading />}>
              <Studio />
            </Suspense>
          }
        />
        <Route
          path="/admin"
          element={
            <Suspense fallback={<Loading />}>
              <Admin />
            </Suspense>
          }
        />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/signup" element={<AuthPage mode="signup" />} />
        <Route path="/about" element={<About />} />
        <Route path="/designs" element={<Designs />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/open/:id" element={<OpenDesignPage />} />
        <Route path="/pro" element={<ProPage />} />
        <Route path="/founding" element={<FoundingPage />} />
        <Route path="/payment" element={<PaymentSoonPage />} />
      </Routes>
      <Footer />
      <WhatsAppButton />
    </>
  );
}
