'use client';
import { ShoppingBasket, LogOut, User as UserIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth, useUser } from '@/firebase';
import { signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';

export default function Header() {
  const auth = useAuth();
  const { user } = useUser();
  const router = useRouter();

  const handleLogout = async () => {
    await signOut(auth);
    router.push('/login');
  };

  return (
    <header className="bg-card/80 backdrop-blur-sm border-b border-border shadow-sm sticky top-0 z-40">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <ShoppingBasket className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              SwiftPay Checkout
            </h1>
          </div>
          {user && (
            <div className="flex items-center gap-4">
               <span className="text-sm text-muted-foreground hidden sm:inline">Welcome, {user.email}</span>
               <Button variant="ghost" size="icon" onClick={() => router.push('/dashboard')}>
                <UserIcon />
               </Button>
              <Button variant="ghost" size="icon" onClick={handleLogout}>
                <LogOut />
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
