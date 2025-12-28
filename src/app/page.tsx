'use client';
import { useUser, useFirestore } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';

import Header from '@/components/header';
import BillingSystem from '@/components/billing-system';

export default function Home() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const [isVerifying, setIsVerifying] = useState(true);
  const [isAllowedToView, setIsAllowedToView] = useState(false);

  useEffect(() => {
    if (isUserLoading) {
      return; 
    }
    if (!user) {
      router.push('/login');
      return;
    }
    if (firestore && user) {
      const adminDocRef = doc(firestore, 'roles_admin', user.uid);
      getDoc(adminDocRef).then(adminDoc => {
        if (adminDoc.exists()) {
          router.push('/admin/dashboard');
        } else {
          setIsAllowedToView(true);
        }
        setIsVerifying(false);
      }).catch(() => {
        // If there's an error (e.g. permissions), assume not admin
        setIsAllowedToView(true);
        setIsVerifying(false);
      });
    }
  }, [user, isUserLoading, router, firestore]);

  if (isUserLoading || isVerifying || !isAllowedToView) {
    return (
      <div className="flex h-screen items-center justify-center no-print">
        <div>Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="px-4 py-6 sm:px-6 lg:px-8 no-print">
        <BillingSystem />
      </main>
    </div>
  );
}
