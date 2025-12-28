'use client';
import Header from '@/components/header';
import { useUser, useFirestore } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Barcode, History, User as UserIcon, LogOut, LayoutDashboard, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';

export default function DashboardPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();


  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
      return;
    }
     if (user && firestore) {
      const checkAdmin = async () => {
        const adminDocRef = doc(firestore, 'roles_admin', user.uid);
        const adminDoc = await getDoc(adminDocRef);
        if (adminDoc.exists()) {
          router.push('/admin/dashboard');
        }
      };
      checkAdmin();
    }
  }, [user, isUserLoading, router, firestore]);

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/login');
    }
  };

  if (isUserLoading || !user) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div>Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <aside className="lg:col-span-3">
            <Card>
              <CardHeader className="flex flex-row items-center gap-4 pb-2">
                <Avatar className="h-16 w-16">
                  <AvatarImage src={user.photoURL || undefined} />
                  <AvatarFallback>{user.email?.charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div>
                  <CardTitle className="text-xl">
                    {user.displayName || user.email?.split('@')[0]}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">User</p>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 font-medium">
                 <Button variant="ghost" className="justify-start gap-2 text-primary bg-primary/10">
                  <LayoutDashboard /> Dashboard
                </Button>
                 <Button variant="ghost" className="justify-start gap-2">
                  <UserIcon /> Profile
                </Button>
                <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/')}>
                  <Barcode /> Start Billing
                </Button>
                 <Button variant="ghost" className="justify-start gap-2">
                  <History /> Order History
                </Button>
                <Button variant="destructive" className="justify-start gap-2 mt-4" onClick={handleLogout}>
                  <LogOut /> Logout
                </Button>
              </CardContent>
            </Card>
          </aside>

          <div className="lg:col-span-9 space-y-8">
            <Card>
              <CardHeader>
                <CardTitle>Welcome to Your Dashboard</CardTitle>
                <CardDescription>
                  Manage your profile, view history, and start new transactions.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2">
                   <Card className="flex flex-col items-center justify-center p-6 text-center hover:bg-accent/50 transition-colors cursor-pointer" onClick={() => router.push('/')}>
                      <ShoppingCart className="h-12 w-12 text-primary mb-4" />
                      <h3 className="text-lg font-semibold">Start New Billing</h3>
                      <p className="text-sm text-muted-foreground mt-1">Begin a new transaction at the checkout.</p>
                   </Card>
                   <Card className="flex flex-col items-center justify-center p-6 text-center hover:bg-accent/50 transition-colors cursor-pointer">
                      <History className="h-12 w-12 text-primary mb-4" />
                      <h3 className="text-lg font-semibold">View Order History</h3>
                      <p className="text-sm text-muted-foreground mt-1">Review your past purchases and receipts.</p>
                   </Card>
                </div>
              </CardContent>
            </Card>
          </div>

        </div>
      </main>
    </div>
  );
}
