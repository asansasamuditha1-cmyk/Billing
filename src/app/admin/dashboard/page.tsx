'use client';
import Header from '@/components/header';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Barcode, Users, FileText, LogOut, LayoutDashboard, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { collection, doc, getDoc, query, orderBy, limit } from 'firebase/firestore';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

export default function AdminDashboardPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();

  const registrationLogsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'registrationLogs'), orderBy('registrationTime', 'desc'), limit(10));
  }, [firestore]);
  
  const { data: registrationLogs, isLoading: logsLoading } = useCollection(registrationLogsQuery);
  const { data: allUsers, isLoading: usersLoading } = useCollection(useMemoFirebase(() => firestore ? collection(firestore, 'users') : null, [firestore]));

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
          // Not an admin, sign out and redirect
          await signOut(auth);
          router.push('/login');
        }
      };
      checkAdmin();
    }
  }, [user, isUserLoading, router, firestore, auth]);

  const handleLogout = async () => {
    if(auth) {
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

  const totalUsers = allUsers?.length || 0;
  const successfulRegistrations = registrationLogs?.filter(log => log.successful).length || 0;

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
                 <Button variant="ghost" className="justify-start gap-2 text-primary bg-accent">
                  <LayoutDashboard /> Dashboard
                </Button>
                 <Button variant="ghost" className="justify-start gap-2">
                  <Users /> User Management
                </Button>
                <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/')}>
                  <Barcode /> Start Billing
                </Button>
                <Button variant="ghost" className="justify-start gap-2">
                  <FileText /> View Logs
                </Button>
                <Button variant="destructive" className="justify-start gap-2 mt-4" onClick={handleLogout}>
                  <LogOut /> Logout
                </Button>
              </CardContent>
            </Card>
          </aside>
          
          <div className="lg:col-span-9 space-y-8">
            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-sm font-medium">Total Users</CardTitle>
                    <Users className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{usersLoading ? '...' : totalUsers}</div>
                    <p className="text-xs text-muted-foreground">Total registered users in the system</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-sm font-medium">Recent Registrations</CardTitle>
                    <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{logsLoading ? '...' : `+${successfulRegistrations}`}</div>
                    <p className="text-xs text-muted-foreground">Successful registrations in the log</p>
                  </CardContent>
                </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Recent Registration Logs</CardTitle>
                <CardDescription>A list of the 10 most recent user registration attempts.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className='hidden md:table-cell'>User Agent</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logsLoading ? (
                      <TableRow><TableCell colSpan={3} className="text-center">Loading logs...</TableCell></TableRow>
                    ) : registrationLogs && registrationLogs.length > 0 ? (
                      registrationLogs?.map(log => (
                        <TableRow key={log.id}>
                          <TableCell className="font-medium">{log.registrationTime?.toDate().toLocaleString()}</TableCell>
                          <TableCell>
                            <Badge variant={log.successful ? 'default' : 'destructive'} className="gap-1">
                              {log.successful ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                              {log.successful ? 'Success' : 'Failed'}
                            </Badge>
                          </TableCell>
                          <TableCell className="truncate max-w-xs hidden md:table-cell">{log.userAgent}</TableCell>
                        </TableRow>
                      ))
                    ) : (
                       <TableRow><TableCell colSpan={3} className="text-center">No registration logs found.</TableCell></TableRow>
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
