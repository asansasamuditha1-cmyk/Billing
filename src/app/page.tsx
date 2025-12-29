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
  const [authStatus, setAuthStatus] = useState<'loading' | 'admin' | 'user' | 'unauthenticated'>('loading');

  useEffect(() => {
    if (isUserLoading) {
      return; 
    }
    if (!user) {
      setAuthStatus('unauthenticated');
      router.push('/login');
      return;
    }
    if (firestore) {
      const adminDocRef = doc(firestore, 'roles_admin', user.uid);
      getDoc(adminDocRef).then(adminDoc => {
        if (adminDoc.exists()) {
          setAuthStatus('admin');
        } else {
          setAuthStatus('user');
        }
      }).catch(() => {
        setAuthStatus('user');
      });
    }
  }, [user, isUserLoading, router, firestore]);

  if (authStatus === 'loading') {
    return (
      <div className="flex h-screen items-center justify-center no-print">
        <div>Loading...</div>
      </div>
    );
  }
  
  if (authStatus === 'admin') {
      router.push('/admin/dashboard');
      return (
        <div className="flex h-screen items-center justify-center no-print">
          <div>Redirecting to admin dashboard...</div>
        </div>
      );
  }

  if (authStatus === 'user') {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Header />
        <main className="px-4 py-6 sm:px-6 lg:px-8 no-print">
          <BillingSystem />
        </main>
      </div>
    );
  }

  return null;
}
