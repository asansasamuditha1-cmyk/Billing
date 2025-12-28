'use client';
import { useUser, useFirestore } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';

import Header from '@/components/header';
import BillingSystem from '@/components/billing-system';
import { useAuth } from '@/firebase';

export default function Home() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  useEffect(() => {
    if (isUserLoading) {
      return; 
    }
    if (!user) {
      router.push('/login');
      return;
    }
    // If the user is logged in, check if they are an admin.
    // Regular users will stay on this page.
    if (firestore) {
      const adminDocRef = doc(firestore, 'roles_admin', user.uid);
      getDoc(adminDocRef).then(adminDoc => {
        if (adminDoc.exists()) {
          router.push('/admin/dashboard');
        }
      });
    }
  }, [user, isUserLoading, router, firestore]);

  // When loading or if the user is not a standard user, show a loading screen.
  // The dashboard pages will handle redirection for admins or other roles.
  if (isUserLoading || !user) {
    return (
      <div className="flex h-screen items-center justify-center no-print">
        <div>Loading...</div>
      </div>
    );
  }

  // If we have a user, and they are not an admin, show the billing system
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="px-4 py-6 sm:px-6 lg:px-8 no-print">
        <BillingSystem />
      </main>
    </div>
  );
}
