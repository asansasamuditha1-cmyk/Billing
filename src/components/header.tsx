'use client';
import { ShoppingBasket, LogOut, User as UserIcon, Languages } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth, useUser } from '@/firebase';
import { signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export default function Header() {
  const auth = useAuth();
  const { user } = useUser();
  const router = useRouter();
  const { t, i18n } = useTranslation();

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
    }
    router.push('/login');
  };
  
  const changeLanguage = (lng: string) => {
    if (i18n.isInitialized) {
      i18n.changeLanguage(lng);
    }
  };

  return (
    <header className="bg-card/80 backdrop-blur-sm border-b border-border shadow-sm sticky top-0 z-40">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <ShoppingBasket className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {t('swiftpay_checkout')}
            </h1>
          </div>
           <div className="flex items-center gap-2">
             <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon">
                    <Languages />
                    <span className="sr-only">Change language</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => changeLanguage('en')}>
                    English
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => changeLanguage('si')}>
                    Sinhala
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

            {user && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground hidden sm:inline">{t('welcome')}, {user.email}</span>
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
      </div>
    </header>
  );
}
