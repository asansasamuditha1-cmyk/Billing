'use client';
import Header from '@/components/header';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Users, LogOut, LayoutDashboard, Barcode, LineChart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { collection, doc, getDoc, query, orderBy } from 'firebase/firestore';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import type { User as FirebaseUserType } from '@/docs/backend-types';

// Extend the user type to include Firestore timestamp types
interface UserWithTimestamps extends Omit<FirebaseUserType, 'registrationDate' | 'lastLogin'> {
  registrationDate?: { toDate: () => Date };
  lastLogin?: { toDate: () => Date };
}

export default function UserManagementPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();

  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'users'), orderBy('registrationDate', 'desc'));
  }, [firestore]);

  const { data: users, isLoading: usersLoading, error: usersError } = useCollection<UserWithTimestamps>(usersQuery);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/admin/login');
      return;
    }
    if (user && firestore) {
      const checkAdmin = async () => {
        const adminDocRef = doc(firestore, 'roles_admin', user.uid);
        const adminDoc = await getDoc(adminDocRef);
        if (!adminDoc.exists()) {
          if (auth) await signOut(auth);
          router.push('/login');
        }
      };
      checkAdmin();
    }
  }, [user, isUserLoading, router, firestore, auth]);

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/admin/login');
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
                  <p className="text-sm text-muted-foreground">Administrator</p>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 font-medium">
                <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/admin/dashboard')}>
                  <LayoutDashboard /> Dashboard
                </Button>
                <Button variant="ghost" className="justify-start gap-2 text-primary bg-primary/10">
                  <Users /> User Management
                </Button>
                <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/admin/transactions')}>
                  <LineChart /> Transaction Analysis
                </Button>
                <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/')}>
                  <Barcode /> Start Billing
                </Button>
                <Button variant="destructive" className="justify-start gap-2 mt-4" onClick={handleLogout}>
                  <LogOut /> Logout
                </Button>
              </CardContent>
            </Card>
          </aside>
          
          <div className="lg:col-span-9">
            <Card>
              <CardHeader>
                <CardTitle>User Management</CardTitle>
                <CardDescription>A list of all registered users in the system.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Username</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Last Login</TableHead>
                      <TableHead>Registered On</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {usersLoading ? (
                      <TableRow><TableCell colSpan={5} className="text-center">Loading users...</TableCell></TableRow>
                    ) : usersError ? (
                       <TableRow><TableCell colSpan={5} className="text-center text-destructive">Error loading users.</TableCell></TableRow>
                    ) : users && users.length > 0 ? (
                      users.map(u => (
                        <TableRow key={u.id}>
                          <TableCell className="font-medium">{u.username}</TableCell>
                          <TableCell>{u.email}</TableCell>
                          <TableCell>
                            <Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>{u.role}</Badge>
                          </TableCell>
                           <TableCell>{u.lastLogin ? u.lastLogin.toDate().toLocaleString() : 'Never'}</TableCell>
                          <TableCell>{u.registrationDate ? u.registrationDate.toDate().toLocaleString() : 'N/A'}</TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow><TableCell colSpan={5} className="text-center">No users found.</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
