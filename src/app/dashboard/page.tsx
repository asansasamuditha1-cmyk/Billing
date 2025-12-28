'use client';
import Header from '@/components/header';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Barcode, History, User as UserIcon, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { useAuth } from '@/firebase';

export default function DashboardPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const auth = useAuth();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [user, isUserLoading, router]);

  const handleLogout = async () => {
    await signOut(auth);
    router.push('/login');
  };

  if (isUserLoading || !user) {
    return <div>Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div className="md:col-span-1">
            <Card>
              <CardHeader className="flex flex-row items-center gap-4">
                <Avatar className="h-16 w-16">
                  <AvatarImage src={user.photoURL || undefined} />
                  <AvatarFallback>{user.email?.charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div>
                  <CardTitle className="text-2xl">
                    {user.displayName || user.email}
                  </CardTitle>
                  <p className="text-muted-foreground">User</p>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                 <Button variant="outline" className="justify-start">
                  <UserIcon className="mr-2" /> Profile
                </Button>
                <Button variant="outline" className="justify-start" onClick={() => router.push('/')}>
                  <Barcode className="mr-2" /> Start Billing
                </Button>
                 <Button variant="outline" className="justify-start">
                  <History className="mr-2" /> Order History
                </Button>
                <Button variant="destructive" className="justify-start" onClick={handleLogout}>
                  <LogOut className="mr-2" /> Logout
                </Button>
              </CardContent>
            </Card>
          </div>
          <div className="md:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Welcome to your Dashboard</CardTitle>
              </CardHeader>
              <CardContent>
                <p>
                  This is your personal user dashboard. From here, you can manage your profile, view your order history, and start a new billing session.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
