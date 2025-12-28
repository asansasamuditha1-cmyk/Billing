'use client';
import Header from '@/components/header';
import { useUser, useFirestore, useCollection, useMemoFirebase, useDoc, setDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Users, LogOut, LayoutDashboard, Barcode, LineChart, Receipt, ArrowLeft, Banknote, CreditCard, Smartphone, Landmark, Save, FileWarning, Download, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { collection, doc, getDoc, query, orderBy, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/textarea';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';


interface TransactionItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

interface Transaction {
  id: string;
  userId: string;
  createdAt: { toDate: () => Date };
  total: number;
  paymentMethod: string;
  items: TransactionItem[];
  cashTendered?: number;
  changeDue?: number;
}

interface AppState {
    initialCashInDrawer: number;
}

export default function TransactionAnalysisPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isVerifying, setIsVerifying] = useState(true);

  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [transactionToDelete, setTransactionToDelete] = useState<Transaction | null>(null);
  const [actualCashInDrawer, setActualCashInDrawer] = useState<number | null>(null);
  const [initialCashInput, setInitialCashInput] = useState<number>(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isReportDialogOpen, setReportDialogOpen] = useState(false);
  const [discrepancyNotes, setDiscrepancyNotes] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  useEffect(() => {
    if (isUserLoading) {
      return;
    }
    if (!user) {
      router.push('/admin/login');
      return;
    }
    if (firestore) {
      const adminDocRef = doc(firestore, 'roles_admin', user.uid);
      getDoc(adminDocRef).then(docSnap => {
        if (docSnap.exists()) {
          setIsAdmin(true);
        } else {
          toast({
            title: 'Access Denied',
            description: 'You do not have administrative privileges.',
            variant: 'destructive',
          });
          if (auth) {
            signOut(auth);
          }
          router.push('/login');
        }
      }).catch(error => {
        console.error("Error checking admin status:", error);
        toast({
          title: 'Error',
          description: 'Could not verify admin status.',
          variant: 'destructive',
        });
        if (auth) signOut(auth);
        router.push('/login');
      }).finally(() => {
        setIsVerifying(false);
      });
    }
  }, [user, isUserLoading, router, firestore, auth, toast]);

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return query(collection(firestore, 'transactions'), orderBy('createdAt', 'desc'));
  }, [firestore, isAdmin]);
  
  const appStateQuery = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return doc(firestore, 'app_state', 'cashDrawer');
  }, [firestore, isAdmin]);

  const { data: transactions, isLoading: transactionsLoading } = useCollection<Transaction>(transactionsQuery);
  const { data: appState, isLoading: appStateLoading } = useDoc<AppState>(appStateQuery);

  
  useEffect(() => {
      if (appState) {
          setInitialCashInput(appState.initialCashInDrawer || 0);
      }
  }, [appState]);

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/admin/login');
    }
  };
  
  const handleSaveInitialCash = async () => {
      if (!firestore) return;
      setIsSaving(true);
      try {
        const appStateRef = doc(firestore, 'app_state', 'cashDrawer');
        setDocumentNonBlocking(appStateRef, { initialCashInDrawer: initialCashInput }, { merge: true });
        toast({
            title: "Saved!",
            description: "Initial cash in drawer has been updated."
        });
      } catch (error) {
        toast({ title: "Save failed", variant: "destructive"});
      } finally {
        setIsSaving(false);
      }
  }
  
  const handleDeleteTransaction = async () => {
    if (!transactionToDelete || !firestore) return;

    try {
        const transactionRef = doc(firestore, 'transactions', transactionToDelete.id);
        deleteDocumentNonBlocking(transactionRef);

        toast({
            title: "Transaction Deleted",
            description: `The transaction has been removed.`,
            variant: "destructive",
        });

    } catch (error) {
        toast({ title: "Delete failed", variant: "destructive"});
    } finally {
        setTransactionToDelete(null);
    }
  };
  
  const handleDownloadPdf = () => {
    if (!transactions || !analysis) {
      toast({
        title: 'No Transactions',
        description: 'There are no transactions to download.',
        variant: 'destructive',
      });
      return;
    }

    toast({ title: 'Generating PDF...', description: 'Please wait a moment.' });

    const docPdf = new jsPDF({ orientation: 'landscape' });

    docPdf.setFontSize(18);
    docPdf.text('Transactions Report', 14, 22);
    docPdf.setFontSize(11);
    docPdf.setTextColor(100);
    docPdf.text(`Generated on: ${new Date().toLocaleString()}`, 14, 30);

    const tableBody = transactions.map(tx => [
      tx.createdAt.toDate().toLocaleString(),
      tx.userId,
      tx.items.length,
      tx.paymentMethod,
      `Rs.${tx.total.toFixed(2)}`,
    ]);
    
    tableBody.push([
        { content: 'Total Revenue', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: `Rs.${analysis.totalSales.toFixed(2)}`, styles: { fontStyle: 'bold' } }
    ]);


    autoTable(docPdf, {
      startY: 35,
      head: [['Date', 'User ID', 'Items', 'Payment', 'Total']],
      body: tableBody,
      headStyles: { fillColor: [41, 128, 185], textColor: 255 },
      styles: { cellPadding: 2, fontSize: 8 },
    });

    docPdf.save(`transactions-report-${new Date().toISOString().split('T')[0]}.pdf`);
  };


  const analysis = useMemo(() => {
    if (!transactions) return null;

    const totalSales = transactions.reduce((sum, tx) => sum + tx.total, 0);
    const totalTransactions = transactions.length;
    
    const paymentMethodCounts = transactions.reduce((acc, tx) => {
        acc[tx.paymentMethod] = (acc[tx.paymentMethod] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);

    const cashTransactions = transactions.filter(tx => tx.paymentMethod.toLowerCase() === 'cash');
    const totalCashSales = cashTransactions.reduce((sum, tx) => sum + tx.total, 0);
    
    const initialCash = appState?.initialCashInDrawer || 0;
    const expectedCashInDrawer = initialCash + totalCashSales;


    return {
        totalSales,
        totalTransactions,
        paymentMethodCounts,
        totalCashSales,
        expectedCashInDrawer
    }
  }, [transactions, appState]);
  
  const cashDifference = useMemo(() => {
    if (actualCashInDrawer === null || !analysis) return null;
    return actualCashInDrawer - analysis.expectedCashInDrawer;
  }, [actualCashInDrawer, analysis]);

  const handleSubmitDiscrepancyReport = async () => {
    if (!user || !firestore || cashDifference === null || !analysis) return;
    setIsSubmittingReport(true);
    
    const logRef = collection(firestore, 'cashDrawerLogs');
    const logData = {
        timestamp: serverTimestamp(),
        userId: user.uid,
        userEmail: user.email,
        expectedAmount: analysis.expectedCashInDrawer,
        actualAmount: actualCashInDrawer,
        difference: cashDifference,
        notes: discrepancyNotes
    };

    try {
        await addDocumentNonBlocking(logRef, logData);
        toast({
            title: "Report Submitted",
            description: "The cash discrepancy has been logged for admin review."
        });
        setDiscrepancyNotes('');
        setReportDialogOpen(false);
    } catch (error) {
        toast({ title: "Report submission failed", variant: "destructive"});
    } finally {
        setIsSubmittingReport(false);
    }
  };


  if (isUserLoading || isVerifying || appStateLoading) {
    return <div className="flex h-screen items-center justify-center"><div>Loading & Verifying Access...</div></div>;
  }
  
  if (!isAdmin) {
      return (
          <div className="flex h-screen items-center justify-center">
            <div>Redirecting...</div>
          </div>
      )
  }
  
  if (selectedTransaction) {
    return (
        <div className="min-h-screen bg-background text-foreground">
            <Header />
            <main className="container mx-auto px-4 py-8">
                <Button variant="outline" onClick={() => setSelectedTransaction(null)} className="mb-4">
                    <ArrowLeft className="mr-2 h-4 w-4" /> Back to Analysis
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
                             {selectedTransaction.paymentMethod.toLowerCase() === 'cash' && (
                                <div className="space-y-1 text-sm">
                                   <div className="flex justify-between"><span>Cash Tendered</span><span>Rs.{selectedTransaction.cashTendered?.toFixed(2) || '0.00'}</span></div>
                                   <div className="flex justify-between"><span>Change Due</span><span>Rs.{selectedTransaction.changeDue?.toFixed(2) || '0.00'}</span></div>
                                  <Separator className="my-2" />
                                </div>
                              )}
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
    <>
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <aside className="lg:col-span-3">
             <Card>
              <CardHeader className="flex flex-row items-center gap-4 pb-2">
                <Avatar className="h-16 w-16">
                  <AvatarImage src={user?.photoURL || undefined} />
                  <AvatarFallback>{user?.email?.charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div>
                  <CardTitle className="text-xl">
                    {user?.displayName || user?.email?.split('@')[0]}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">Administrator</p>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 font-medium">
                <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/admin/dashboard')}>
                  <LayoutDashboard /> Dashboard
                </Button>
                <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/admin/user-management')}>
                  <Users /> User Management
                </Button>
                <Button variant="ghost" className="justify-start gap-2 text-primary bg-primary/10">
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
          
          <div className="lg:col-span-9 space-y-8">
            <Card>
                <CardHeader>
                    <CardTitle>Sales Overview</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-3">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
                            <Landmark className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">Rs.{analysis?.totalSales.toFixed(2) || '0.00'}</div>
                        </CardContent>
                    </Card>
                     <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium">Total Transactions</CardTitle>
                            <Receipt className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{analysis?.totalTransactions || 0}</div>
                        </CardContent>
                    </Card>
                     <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium">Payment Methods</CardTitle>
                        </CardHeader>
                        <CardContent className="flex gap-4 items-center">
                            <div className="flex items-center gap-2 text-sm">
                                <Banknote className="h-5 w-5 text-muted-foreground"/>
                                {analysis?.paymentMethodCounts['Cash'] || 0}
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                                <CreditCard className="h-5 w-5 text-muted-foreground"/>
                                {analysis?.paymentMethodCounts['Credit Card'] || 0}
                            </div>
                             <div className="flex items-center gap-2 text-sm">
                                <Smartphone className="h-5 w-5 text-muted-foreground"/>
                                {analysis?.paymentMethodCounts['Mobile'] || 0}
                            </div>
                        </CardContent>
                    </Card>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Cash Ledger</CardTitle>
                    <CardDescription>Summary of all cash transactions to balance the drawer.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="space-y-2">
                      <Label htmlFor="initial-cash">Initial Cash in Drawer (Start of Day)</Label>
                      <div className="flex gap-2">
                        <Input
                            id="initial-cash"
                            type="number"
                            placeholder="Enter starting cash amount"
                            value={initialCashInput}
                            onChange={(e) => setInitialCashInput(e.target.value ? parseFloat(e.target.value) : 0)}
                            disabled={isSaving}
                        />
                        <Button onClick={handleSaveInitialCash} disabled={isSaving}>
                            <Save className="mr-2 h-4 w-4" />
                            {isSaving ? "Saving..." : "Save"}
                        </Button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-lg border p-4">
                            <p className="text-sm text-muted-foreground">Total Cash Sales</p>
                            <p className="text-2xl font-bold">Rs.{analysis?.totalCashSales.toFixed(2) || '0.00'}</p>
                        </div>
                        <div className="rounded-lg border p-4">
                            <p className="text-sm text-muted-foreground">Expected Cash in Drawer</p>
                            <p className="text-2xl font-bold text-primary">Rs.{analysis?.expectedCashInDrawer.toFixed(2) || '0.00'}</p>
                        </div>
                    </div>
                     <div className="space-y-4">
                        <div>
                          <Label htmlFor="actual-cash" className="text-base">Actual Cash in Drawer (End of Day)</Label>
                          <Input
                            id="actual-cash"
                            type="number"
                            placeholder="Enter counted cash amount"
                            value={actualCashInDrawer ?? ''}
                            onChange={(e) => setActualCashInDrawer(e.target.value ? parseFloat(e.target.value) : null)}
                            className="mt-2 text-lg"
                          />
                        </div>

                        {cashDifference !== null && (
                          <div className={cn(
                            "rounded-lg p-4 flex items-center justify-between",
                            cashDifference === 0 ? "bg-green-100 dark:bg-green-900/50" : "bg-orange-100 dark:bg-orange-900/50"
                          )}>
                              <div>
                                <p className={cn(
                                  "text-sm font-medium",
                                   cashDifference === 0 ? "text-green-800 dark:text-green-200" : "text-orange-800 dark:text-orange-200"
                                )}>
                                  {cashDifference === 0 ? "Ledger Balanced" : cashDifference > 0 ? "Surplus" : "Deficit"}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                   {cashDifference === 0 ? "Expected and actual cash match." : "Difference between expected and actual cash."}
                                </p>
                              </div>
                              <div className='flex items-center gap-4'>
                                <p className={cn(
                                  "text-2xl font-bold",
                                  cashDifference === 0 ? "text-green-600 dark:text-green-400" :
                                  cashDifference > 0 ? "text-green-600 dark:text-green-400" : "text-destructive"
                                )}>
                                  {cashDifference >= 0 ? `+Rs.${cashDifference.toFixed(2)}` : `-Rs.${Math.abs(cashDifference).toFixed(2)}`}
                                </p>
                                {cashDifference !== 0 && (
                                    <Button variant="outline" size="sm" onClick={() => setReportDialogOpen(true)}>
                                        <FileWarning className="mr-2 h-4 w-4" />
                                        Report
                                    </Button>
                                )}
                              </div>
                          </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                    <CardTitle>All Transactions</CardTitle>
                    <CardDescription>A list of all transactions recorded in the system.</CardDescription>
                </div>
                <Button variant="outline" onClick={handleDownloadPdf}>
                    <Download className="mr-2 h-4 w-4" />
                    Download PDF
                </Button>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>User ID</TableHead>
                      <TableHead>Items</TableHead>
                      <TableHead>Payment</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-center">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactionsLoading ? (
                      <TableRow><TableCell colSpan={6} className="text-center">Loading transactions...</TableCell></TableRow>
                    ) : transactions && transactions.length > 0 ? (
                      transactions.map(tx => (
                        <TableRow key={tx.id}>
                          <TableCell className="font-medium">{tx.createdAt.toDate().toLocaleString()}</TableCell>
                          <TableCell className="text-xs font-mono">{tx.userId}</TableCell>
                          <TableCell>{tx.items.length}</TableCell>
                          <TableCell>
                            <Badge variant="secondary">{tx.paymentMethod}</Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono">Rs.{tx.total.toFixed(2)}</TableCell>
                          <TableCell className="text-center space-x-1">
                            <Button variant="ghost" size="icon" onClick={() => setSelectedTransaction(tx)}>
                                <Receipt className="h-4 w-4"/>
                            </Button>
                            <Button variant="ghost" size="icon" className="text-destructive/70 hover:text-destructive" onClick={() => setTransactionToDelete(tx)}>
                                <Trash2 className="h-4 w-4"/>
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow><TableCell colSpan={6} className="text-center">No transactions found.</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
    
    <Dialog open={isReportDialogOpen} onOpenChange={setReportDialogOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Report Cash Discrepancy</DialogTitle>
                <DialogDescription>
                    Provide notes about the discrepancy. This will be logged for admin review.
                </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
                <div className="grid grid-cols-3 items-center text-sm">
                    <span className="text-muted-foreground">Expected</span>
                    <span className="col-span-2 font-mono">Rs.{analysis?.expectedCashInDrawer.toFixed(2)}</span>
                </div>
                 <div className="grid grid-cols-3 items-center text-sm">
                    <span className="text-muted-foreground">Actual</span>
                    <span className="col-span-2 font-mono">Rs.{actualCashInDrawer?.toFixed(2)}</span>
                </div>
                 <div className="grid grid-cols-3 items-center text-sm font-bold">
                    <span className="text-muted-foreground">Difference</span>
                    <span className={cn("col-span-2 font-mono", cashDifference && cashDifference < 0 ? 'text-destructive' : 'text-green-500')}>
                        {cashDifference && cashDifference > 0 ? '+' : ''}Rs.{cashDifference?.toFixed(2)}
                    </span>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="notes">Notes</Label>
                    <Textarea 
                        id="notes" 
                        placeholder="e.g., 'Recounted twice, unsure where the difference is from.'"
                        value={discrepancyNotes}
                        onChange={(e) => setDiscrepancyNotes(e.target.value)}
                        disabled={isSubmittingReport}
                    />
                </div>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setReportDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSubmitDiscrepancyReport} disabled={isSubmittingReport || !discrepancyNotes}>
                    {isSubmittingReport ? 'Submitting...' : 'Submit Report'}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
    
    <AlertDialog open={!!transactionToDelete} onOpenChange={(isOpen) => !isOpen && setTransactionToDelete(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete this transaction record.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => setTransactionToDelete(null)}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDeleteTransaction} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}

    