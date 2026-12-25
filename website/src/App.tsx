import { ArchitectureSection } from './components/ArchitectureSection';
import { BenchmarkSection } from './components/BenchmarkSection';
import { DocsSection } from './components/DocsSection';
import { FeaturesSection } from './components/FeaturesSection';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { Navbar } from './components/Navbar';
import { PlaygroundSection } from './components/PlaygroundSection';
import { QuickstartSection } from './components/QuickstartSection';
import { ReleaseProvider } from './context/ReleaseContext';

export function App() {
  return (
    <ReleaseProvider>
      <div id="top" className="min-h-screen bg-[#0A0B0E] text-[#F1F5F9]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[#E85D2A] focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:font-semibold focus:text-white"
        >
          Skip to main content
        </a>

        <Navbar />

        <main id="main-content">
          <HeroSection />
          <FeaturesSection />
          <PlaygroundSection />
          <ArchitectureSection />
          <BenchmarkSection />
          <QuickstartSection />
          <DocsSection />
        </main>

        <Footer />
      </div>
    </ReleaseProvider>
  );
}

export default App;
