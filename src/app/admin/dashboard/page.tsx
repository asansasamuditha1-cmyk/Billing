'use client';
import Header from '@/components/header';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Barcode, Users, FileText, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { collection, doc, getDoc } from 'firebase/firestore';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function AdminDashboardPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();

  const registrationLogsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'registrationLogs');
  }, [firestore]);
  
  const { data: registrationLogs, isLoading: logsLoading } = useCollection(registrationLogsQuery);


  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/admin/login');
      return;
    }
    if (user) {
      const checkAdmin = async () => {
        const adminDocRef = doc(firestore, 'roles_admin', user.uid);
        const adminDoc = await getDoc(adminDocRef);
        if (!adminDoc.exists()) {
          router.push('/login');
        }
      };
      checkAdmin();
    }
  }, [user, isUserLoading, router, firestore]);

  const handleLogout = async () => {
    await signOut(auth);
    router.push('/admin/login');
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
                  <p className="text-muted-foreground">Administrator</p>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                 <Button variant="outline" className="justify-start">
                  <Users className="mr-2" /> User Management
                </Button>
                <Button variant="outline" className="justify-start" onClick={() => router.push('/')}>
                  <Barcode className="mr-2" /> Start Billing
                </Button>
                 <Button variant="outline" className="justify-start">
                  <FileText className="mr-2" /> View Logs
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
                <CardTitle>Admin Dashboard</CardTitle>
              </CardHeader>
              <CardContent>
                <p>
                  Welcome, admin. Here you can manage users, view system logs, and perform other administrative tasks.
                </p>
              </CardContent>
            </Card>
            <Card className="mt-8">
              <CardHeader>
                <CardTitle>Registration Logs</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>User Agent</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logsLoading ? (
                      <TableRow><TableCell colSpan={3}>Loading logs...</TableCell></TableRow>
                    ) : (
                      registrationLogs?.map(log => (
                        <TableRow key={log.id}>
                          <TableCell>{log.registrationTime?.toDate().toLocaleString()}</TableCell>
                          <TableCell>{log.successful ? 'Success' : 'Failed'}</TableCell>
                          <TableCell className="truncate max-w-xs">{log.userAgent}</TableCell>
                        </TableRow>
                      ))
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
