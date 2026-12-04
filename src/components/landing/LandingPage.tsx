import HeroSection from './HeroSection';
import UseCasesSection from './UseCasesSection';
import TeamsSection from './TeamsSection';
import ProductTour from './ProductTour';
import HowItWorksSection from './HowItWorksSection';
import PlatformsSection from './PlatformsSection';
import PricingSection from './PricingSection';
import FAQSection from './FAQSection';
import ComparisonSection from './ComparisonSection';
import CTASection from './CTASection';

/** Landing narrative: promise → who it is for → what you get → how → where → price → answers → compare → act. */
const LandingPage = () => (
  <div className="text-slate-800 dark:text-slate-200">
    <HeroSection />
    <UseCasesSection />
    <TeamsSection />
    <ProductTour />
    <HowItWorksSection />
    <PlatformsSection />
    <PricingSection />
    <FAQSection />
    <ComparisonSection />
    <CTASection />
  </div>
);

export default LandingPage;
