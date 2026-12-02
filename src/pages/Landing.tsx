import { useRedirectSignedIn } from '@/hooks/useRedirectSignedIn';
import LandingNav from '@/components/landing/LandingNav';
import LandingPage from '@/components/landing/LandingPage';
import Footer from '@/components/landing/Footer';
import SEO from '@/components/SEO';
import { faqs } from '@/lib/faqData';

const Landing = () => {
  useRedirectSignedIn();

  return (
    <div className="mk min-h-screen overflow-x-hidden bg-white font-body dark:bg-[#0a0a0f]">
      <SEO 
        title="TaskMate – Never Forget Bills, Deadlines & Chores | Smart To-Do & Reminder App"
        description="Type or speak what's on your mind and TaskMate turns it into tasks and reminders that keep nudging until it's done. Free on Android, Web and Windows."
        includeOrgSchema={true}
        includeSoftwareSchema={true}
        faqList={faqs}
      />
      <LandingNav />
      
      <main>
        <LandingPage />
      </main>
      <Footer />
    </div>
  );
};

export default Landing;
