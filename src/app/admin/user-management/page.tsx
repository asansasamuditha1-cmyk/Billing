'use client';
import Header from '@/components/header';
import { useUser, useFirestore, useCollection, useMemoFirebase, deleteDocumentNonBlocking } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Users, LogOut, LayoutDashboard, Barcode, LineChart, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { collection, doc, getDoc, query, orderBy, writeBatch } from 'firebase/firestore';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import type { User as FirebaseUserType } from '@/docs/backend-types';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';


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
  const { toast } = useToast();
  const [userToDelete, setUserToDelete] = useState<UserWithTimestamps | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isVerifying, setIsVerifying] = useState(true);

  useEffect(() => {
    if (isUserLoading) return;
    if (!user) {
      router.push('/admin/login');
      return;
    }
    if (user && firestore) {
      const checkAdmin = async () => {
        setIsVerifying(true);
        try {
          const adminDocRef = doc(firestore, 'roles_admin', user.uid);
          const adminDoc = await getDoc(adminDocRef);
          if (adminDoc.exists()) {
            setIsAdmin(true);
          } else {
             toast({
              title: 'Access Denied',
              description: 'You do not have administrative privileges.',
              variant: 'destructive',
            });
            if (auth) await signOut(auth);
            router.push('/login');
          }
        } catch (error) {
           console.error("Error checking admin status:", error);
            toast({
              title: 'Error',
              description: 'Could not verify admin status.',
              variant: 'destructive',
            });
            if (auth) await signOut(auth);
            router.push('/login');
        } finally {
            setIsVerifying(false);
        }
      };
      checkAdmin();
    }
  }, [user, isUserLoading, router, firestore, auth, toast]);

  const usersQuery = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return query(collection(firestore, 'users'), orderBy('registrationDate', 'desc'));
  }, [firestore, isAdmin]);

  const { data: users, isLoading: usersLoading, error: usersError } = useCollection<UserWithTimestamps>(usersQuery);

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/admin/login');
    }
  };
  
  const handleDeleteUser = async () => {
    if (!userToDelete || !firestore || !user) return;
    
    if (userToDelete.id === user.uid) {
        toast({
            title: "Cannot Delete Self",
            description: "Administrators cannot delete their own account.",
            variant: "destructive",
        });
        setUserToDelete(null);
        return;
    }

    try {
        const batch = writeBatch(firestore);

        const userDocRef = doc(firestore, 'users', userToDelete.id);
        batch.delete(userDocRef);

        if (userToDelete.role === 'admin') {
            const adminRoleRef = doc(firestore, 'roles_admin', userToDelete.id);
            batch.delete(adminRoleRef);
        }
        
        await batch.commit();
        
        toast({
            title: "User Deleted",
            description: `User ${userToDelete.email} has been deleted from Firestore.`,
            variant: "destructive"
        });

    } catch (error) {
        console.error("Error deleting user:", error);
        toast({
            title: "Error",
            description: "Failed to delete user. The user might still exist in Firebase Authentication.",
            variant: "destructive",
        });
    } finally {
        setUserToDelete(null);
    }
  };


  if (isUserLoading || isVerifying || !user) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div>Loading & Verifying Access...</div>
      </div>
    );
  }

  return (
    <>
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
                      <TableHead className="text-center">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {usersLoading ? (
                      <TableRow><TableCell colSpan={6} className="text-center">Loading users...</TableCell></TableRow>
                    ) : usersError ? (
                       <TableRow><TableCell colSpan={6} className="text-center text-destructive">Error loading users.</TableCell></TableRow>
                    ) : users && users.length > 0 ? (
                      users.map(u => (
                        <TableRow key={u.id}>
                          <TableCell className="font-medium">{u.username}</TableCell>
                          <TableCell>{u.email}</TableCell>
                          <TableCell>
                            <Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>{u.role || 'user'}</Badge>
                          </TableCell>
                           <TableCell>{u.lastLogin ? u.lastLogin.toDate().toLocaleString() : 'Never'}</TableCell>
                          <TableCell>{u.registrationDate ? u.registrationDate.toDate().toLocaleString() : 'N/A'}</TableCell>
                          <TableCell className="text-center">
                            <Button variant="ghost" size="icon" className="text-destructive/70 hover:text-destructive" onClick={() => setUserToDelete(u)} disabled={u.id === user.uid}>
                                <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow><TableCell colSpan={6} className="text-center">No users found.</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
    
    <AlertDialog open={!!userToDelete} onOpenChange={(isOpen) => !isOpen && setUserToDelete(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete the user <span className="font-bold">{userToDelete?.email}</span> and all associated data from the database. This does not remove the user from Firebase Authentication.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => setUserToDelete(null)}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDeleteUser} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            Delete User
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    </>
  );
}
