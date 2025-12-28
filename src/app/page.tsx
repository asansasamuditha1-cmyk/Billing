import Header from '@/components/header';
import BillingSystem from '@/components/billing-system';

export default function Home() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="px-4 py-6 sm:px-6 lg:px-8">
        <BillingSystem />
      </main>
    </div>
  );
}
