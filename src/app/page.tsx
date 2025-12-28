'use client';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase';

import Header from '@/components/header';
import BillingSystem from '@/components/billing-system';

export default function Home() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  useEffect(() => {
    if (!isUserLoading) {
      if (user) {
        const checkAdmin = async () => {
          const adminDocRef = doc(firestore, 'roles_admin', user.uid);
          const adminDoc = await getDoc(adminDocRef);
          if (adminDoc.exists()) {
            router.push('/admin/dashboard');
          } else {
            router.push('/dashboard');
          }
        };
        checkAdmin();
      } else {
        router.push('/login');
      }
    }
  }, [user, isUserLoading, router, firestore]);
  
  // Show a loading state or the main app content if user is already determined
  if (isUserLoading || user) {
    // You can replace this with a proper loading spinner
    return <div>Loading...</div>;
  }

  // This part will likely not be reached due to the redirect, but it's good practice.
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="px-4 py-6 sm:px-6 lg:px-8">
        <BillingSystem />
      </main>
    </div>
  );
}
