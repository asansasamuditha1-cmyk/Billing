'use client';
import Header from '@/components/header';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Barcode, History, User as UserIcon, LogOut, LayoutDashboard, FileText, Package, Receipt, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { collection, query, where, orderBy, doc, getDoc } from 'firebase/firestore';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';

interface TransactionItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

interface Transaction {
  id: string;
  createdAt: { toDate: () => Date };
  total: number;
  paymentMethod: string;
  items: TransactionItem[];
}

export default function OrderHistoryPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(
      collection(firestore, 'transactions'), 
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
  }, [firestore, user]);

  const { data: transactions, isLoading: transactionsLoading } = useCollection<Transaction>(transactionsQuery);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [user, isUserLoading, router]);

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/login');
    }
  };

  if (isUserLoading || !user) {
    return <div className="flex h-screen items-center justify-center"><div>Loading...</div></div>;
  }
  
  if (selectedTransaction) {
    return (
        <div className="min-h-screen bg-background text-foreground">
            <Header />
            <main className="container mx-auto px-4 py-8">
                <Button variant="outline" onClick={() => setSelectedTransaction(null)} className="mb-4">
                    <ArrowLeft className="mr-2 h-4 w-4" /> Back to History
                </Button>
                <Card>
                    <CardHeader>
                        <CardTitle>Receipt</CardTitle>
                        <CardDescription>
                            Transaction from {selectedTransaction.createdAt.toDate().toLocaleString()}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            <ScrollArea className="h-64">
                                {selectedTransaction.items.map(item => (
                                    <div key={item.id} className="flex justify-between items-center py-2">
                                        <div>
                                            <p className="font-medium">{item.name}</p>
                                            <p className="text-sm text-muted-foreground">
                                                {item.quantity} x Rs.{item.price.toFixed(2)}
                                            </p>
                                        </div>
                                        <p>Rs.{(item.quantity * item.price).toFixed(2)}</p>
                                    </div>
                                ))}
                            </ScrollArea>
                            <Separator />
                            <div className="flex justify-between font-bold text-lg">
                                <span>Total</span>
                                <span>Rs.{selectedTransaction.total.toFixed(2)}</span>
                            </div>
                            <Separator />
                            <div className="text-center text-muted-foreground">
                                Paid with: {selectedTransaction.paymentMethod}
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </main>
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
                 <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/dashboard')}>
                  <LayoutDashboard /> Dashboard
                </Button>
                 <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/dashboard/profile')}>
                  <UserIcon /> Profile
                </Button>
                <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/')}>
                  <Barcode /> Start Billing
                </Button>
                 <Button variant="ghost" className="justify-start gap-2 text-primary bg-primary/10">
                  <History /> Order History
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
                <CardTitle>Order History</CardTitle>
                <CardDescription>A list of your past transactions.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Total Items</TableHead>
                      <TableHead>Payment Method</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-center">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactionsLoading ? (
                      <TableRow><TableCell colSpan={5} className="text-center">Loading history...</TableCell></TableRow>
                    ) : transactions && transactions.length > 0 ? (
                      transactions.map(tx => (
                        <TableRow key={tx.id}>
                          <TableCell className="font-medium">{tx.createdAt.toDate().toLocaleString()}</TableCell>
                          <TableCell>{tx.items.length}</TableCell>
                          <TableCell>
                            <Badge variant="secondary">{tx.paymentMethod}</Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono">Rs.{tx.total.toFixed(2)}</TableCell>
                          <TableCell className="text-center">
                            <Button variant="ghost" size="sm" onClick={() => setSelectedTransaction(tx)}>
                                <Receipt className="mr-2 h-4 w-4"/> View
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow><TableCell colSpan={5} className="text-center">No transactions found.</TableCell></TableRow>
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
