'use client';
import Header from '@/components/header';
import { useUser, useFirestore, useCollection, useMemoFirebase, setDocumentNonBlocking, deleteDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import * as z from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Barcode, Users, FileText, LogOut, LayoutDashboard, AlertCircle, CheckCircle2, PackagePlus, Trash2, Package, LineChart, FileWarning, Edit } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signOut } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { collection, doc, getDoc, query, orderBy, limit } from 'firebase/firestore';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import type { Product } from '@/lib/products';
import type { User as FirebaseUserType } from '@/docs/backend-types';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";


const productSchema = z.object({
  name: z.string().min(3, { message: "Product name must be at least 3 characters." }),
  price: z.coerce.number().positive({ message: "Price must be a positive number." }),
  stock: z.coerce.number().int().min(0, { message: "Stock can't be negative." }),
  barcode: z.string().min(5, { message: "Barcode must be at least 5 characters." }),
  unit: z.enum(['units', 'kg', 'liters'], { required_error: "Please select a unit." }),
});

const updateStockSchema = z.object({
  stock: z.coerce.number().int().min(0, { message: "Stock can't be negative." }),
});

type ProductFormValues = z.infer<typeof productSchema>;
type UpdateStockFormValues = z.infer<typeof updateStockSchema>;

interface RegistrationLog {
  id: string;
  registrationTime: { toDate: () => Date };
  successful: boolean;
  userAgent: string;
}

interface CashDrawerLog {
  id: string;
  timestamp: { toDate: () => Date };
  userEmail: string;
  expectedAmount: number;
  actualAmount: number;
  difference: number;
  notes: string;
}

export default function AdminDashboardPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [logToDelete, setLogToDelete] = useState<RegistrationLog | null>(null);
  const [cashLogToDelete, setCashLogToDelete] = useState<CashDrawerLog | null>(null);
  const [productToEdit, setProductToEdit] = useState<Product | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isVerifying, setIsVerifying] = useState(true);

  const { control, register, handleSubmit, reset, formState: { errors } } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
  });
  
  const { register: registerStock, handleSubmit: handleSubmitStock, reset: resetStock, formState: { errors: stockErrors } } = useForm<UpdateStockFormValues>({
    resolver: zodResolver(updateStockSchema),
  });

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
            if (auth) {
              await signOut(auth);
            }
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
    return collection(firestore, 'users');
  }, [firestore, isAdmin]);

  const registrationLogsQuery = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return query(collection(firestore, 'registrationLogs'), orderBy('registrationTime', 'desc'), limit(10));
  }, [firestore, isAdmin]);
  
  const cashDrawerLogsQuery = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return query(collection(firestore, 'cashDrawerLogs'), orderBy('timestamp', 'desc'), limit(10));
  }, [firestore, isAdmin]);

  const productsQuery = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return query(collection(firestore, 'products'), orderBy('name'));
  }, [firestore, isAdmin]);

  const { data: users, isLoading: usersLoading, error: usersError } = useCollection<FirebaseUserType>(usersQuery);
  const { data: registrationLogs, isLoading: logsLoading } = useCollection<RegistrationLog>(registrationLogsQuery);
  const { data: products, isLoading: productsLoading } = useCollection<Product>(productsQuery);
  const { data: cashDrawerLogs, isLoading: cashLogsLoading } = useCollection<CashDrawerLog>(cashDrawerLogsQuery);
  
  const totalUsers = users ? users.length : '...';
  
  useEffect(() => {
    if (productToEdit) {
      resetStock({ stock: productToEdit.stock });
    }
  }, [productToEdit, resetStock]);


  const handleLogout = async () => {
    if(auth) {
      await signOut(auth);
      router.push('/admin/login');
    }
  };

  const onProductSubmit = async (data: ProductFormValues) => {
    if (!firestore) return;
    setIsSubmitting(true);

    try {
      const productRef = doc(firestore, 'products', data.barcode);

      const productNameLower = data.name.toLowerCase();
      let randomImage = PlaceHolderImages.find(img => 
        img.imageHint.split(' ').some(hint => productNameLower.includes(hint))
      );
      
      if (!randomImage) {
        randomImage = PlaceHolderImages[Math.floor(Math.random() * PlaceHolderImages.length)];
      }
      
      const productData = {
        id: data.barcode,
        name: data.name,
        price: data.price,
        stock: data.stock,
        barcode: data.barcode,
        imageUrl: randomImage.imageUrl,
        imageHint: randomImage.imageHint,
        unit: data.unit,
      };

      setDocumentNonBlocking(productRef, productData, { merge: true });

      toast({
        title: "Product Added",
        description: `${data.name} has been added to the catalog.`,
      });
      reset();

    } catch (error) {
       console.error("Error adding product: ", error);
       toast({
        title: "Error",
        description: "Failed to add product. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };
  
  const onUpdateStockSubmit = (data: UpdateStockFormValues) => {
    if (!productToEdit || !firestore) return;

    const productRef = doc(firestore, 'products', productToEdit.id);
    updateDocumentNonBlocking(productRef, { stock: data.stock });

    toast({
      title: "Stock Updated",
      description: `Stock for ${productToEdit.name} has been set to ${data.stock}.`,
    });
    setProductToEdit(null);
  };

  const handleDeleteProduct = () => {
    if (!productToDelete || !firestore) return;

    const productRef = doc(firestore, 'products', productToDelete.id);
    deleteDocumentNonBlocking(productRef);

    toast({
      title: "Product Deleted",
      description: `${productToDelete.name} has been removed from the catalog.`,
      variant: "destructive",
    });

    setProductToDelete(null); 
  };

  const handleDeleteLog = () => {
    if (!logToDelete || !firestore) return;

    const logRef = doc(firestore, 'registrationLogs', logToDelete.id);
    deleteDocumentNonBlocking(logRef);

    toast({
      title: "Log Deleted",
      description: `The registration log has been removed.`,
      variant: "destructive",
    });

    setLogToDelete(null);
  };
  
  const handleDeleteCashLog = () => {
      if (!cashLogToDelete || !firestore) return;

      const logRef = doc(firestore, 'cashDrawerLogs', cashLogToDelete.id);
      deleteDocumentNonBlocking(logRef);

      toast({
        title: "Log Deleted",
        description: `The cash discrepancy log has been removed.`,
        variant: "destructive",
      });

      setCashLogToDelete(null);
  }

  if (isUserLoading || isVerifying || !isAdmin) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div>Loading & Verifying Access...</div>
      </div>
    );
  }

  const successfulRegistrations = registrationLogs?.filter(log => log.successful).length || 0;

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
                 <Button variant="ghost" className="justify-start gap-2 text-primary bg-primary/10">
                  <LayoutDashboard /> Dashboard
                </Button>
                 <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/admin/user-management')}>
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
          
          <div className="lg:col-span-9 space-y-8">
            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-sm font-medium">Total Users</CardTitle>
                    <Users className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{usersLoading ? '...' : totalUsers}</div>
                     <p className="text-xs text-muted-foreground">
                      {usersError ? 'Error loading users' : 'Total registered users'}
                    </p>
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
                <CardTitle className="flex items-center gap-2"><PackagePlus /> Add New Product</CardTitle>
                <CardDescription>Fill out the form to add a new product to the catalog.</CardDescription>
              </CardHeader>
              <form onSubmit={handleSubmit(onProductSubmit)}>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Product Name</Label>
                      <Input id="name" {...register('name')} disabled={isSubmitting} />
                      {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="barcode">Barcode (SKU)</Label>
                      <Input id="barcode" {...register('barcode')} disabled={isSubmitting} />
                      {errors.barcode && <p className="text-sm text-destructive">{errors.barcode.message}</p>}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="price">Price</Label>
                      <Input id="price" type="number" step="0.01" {...register('price')} disabled={isSubmitting} />
                      {errors.price && <p className="text-sm text-destructive">{errors.price.message}</p>}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="stock">Stock Quantity</Label>
                      <Input id="stock" type="number" {...register('stock')} disabled={isSubmitting} />
                      {errors.stock && <p className="text-sm text-destructive">{errors.stock.message}</p>}
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="unit">Unit</Label>
                        <Controller
                          control={control}
                          name="unit"
                          render={({ field }) => (
                            <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isSubmitting}>
                              <SelectTrigger id="unit">
                                <SelectValue placeholder="Select unit" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="units">Units</SelectItem>
                                <SelectItem value="kg">Kilograms (kg)</SelectItem>
                                <SelectItem value="liters">Liters (L)</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        />
                        {errors.unit && <p className="text-sm text-destructive">{errors.unit.message}</p>}
                    </div>
                  </div>
                </CardContent>
                <CardFooter>
                   <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Adding Product...' : 'Add Product'}
                  </Button>
                </CardFooter>
              </form>
            </Card>
            
            <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><FileWarning /> Cash Discrepancy Logs</CardTitle>
                  <CardDescription>A list of recent cash drawer discrepancies reported by users.</CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Time</TableHead>
                        <TableHead>User</TableHead>
                        <TableHead className="text-right">Expected</TableHead>
                        <TableHead className="text-right">Actual</TableHead>
                        <TableHead className="text-right">Difference</TableHead>
                        <TableHead>Notes</TableHead>
                        <TableHead className="text-center">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cashLogsLoading ? (
                        <TableRow><TableCell colSpan={7} className="text-center">Loading logs...</TableCell></TableRow>
                      ) : cashDrawerLogs && cashDrawerLogs.length > 0 ? (
                        cashDrawerLogs.map(log => (
                          <TableRow key={log.id}>
                            <TableCell className="text-xs">{log.timestamp.toDate().toLocaleString()}</TableCell>
                            <TableCell className="text-xs">{log.userEmail}</TableCell>
                            <TableCell className="text-right font-mono text-xs">Rs.{log.expectedAmount.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">Rs.{log.actualAmount.toFixed(2)}</TableCell>
                            <TableCell className={cn("text-right font-mono text-xs font-bold", log.difference < 0 ? 'text-destructive' : 'text-green-500')}>
                              {log.difference > 0 ? '+' : ''}Rs.{log.difference.toFixed(2)}
                            </TableCell>
                            <TableCell className="text-xs max-w-xs truncate">{log.notes}</TableCell>
                            <TableCell className="text-center">
                              <Button variant="ghost" size="icon" className="text-destructive/70 hover:text-destructive" onClick={() => setCashLogToDelete(log)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow><TableCell colSpan={7} className="text-center">No cash discrepancies logged.</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
            </Card>


            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Package /> Product Catalog</CardTitle>
                <CardDescription>View and manage existing products in the catalog.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product Name</TableHead>
                      <TableHead>Barcode</TableHead>
                      <TableHead className="text-right">Price</TableHead>
                      <TableHead className="text-right">Stock</TableHead>
                      <TableHead className="text-center">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {productsLoading ? (
                      <TableRow><TableCell colSpan={5} className="text-center">Loading products...</TableCell></TableRow>
                    ) : products && products.length > 0 ? (
                      products.map(product => (
                        <TableRow key={product.id}>
                          <TableCell className="font-medium">{product.name}</TableCell>
                          <TableCell>{product.barcode}</TableCell>
                          <TableCell className="text-right">Rs.{product.price.toFixed(2)}</TableCell>
                          <TableCell className="text-right">{product.stock} {product.unit}</TableCell>
                          <TableCell className="text-center space-x-2">
                             <Button variant="ghost" size="icon" className="text-blue-500/70 hover:text-blue-500" onClick={() => setProductToEdit(product)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" className="text-destructive/70 hover:text-destructive" onClick={() => setProductToDelete(product)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow><TableCell colSpan={5} className="text-center">No products in catalog.</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle><FileText /> Recent Registration Logs</CardTitle>
                <CardDescription>A list of the 10 most recent user registration attempts.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className='hidden md:table-cell'>User Agent</TableHead>
                      <TableHead className="text-center">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logsLoading ? (
                      <TableRow><TableCell colSpan={4} className="text-center">Loading logs...</TableCell></TableRow>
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
                           <TableCell className="text-center">
                            <Button variant="ghost" size="icon" className="text-destructive/70 hover:text-destructive" onClick={() => setLogToDelete(log)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                       <TableRow><TableCell colSpan={4} className="text-center">No registration logs found.</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
    
    <AlertDialog open={!!productToDelete} onOpenChange={(isOpen) => !isOpen && setProductToDelete(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete the product
            <span className="font-semibold"> {productToDelete?.name} </span>
            from the catalog.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => setProductToDelete(null)}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDeleteProduct} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog open={!!logToDelete} onOpenChange={(isOpen) => !isOpen && setLogToDelete(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete this registration log.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => setLogToDelete(null)}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDeleteLog} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    
    <AlertDialog open={!!cashLogToDelete} onOpenChange={(isOpen) => !isOpen && setCashLogToDelete(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete this cash discrepancy log.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => setCashLogToDelete(null)}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDeleteCashLog} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <Dialog open={!!productToEdit} onOpenChange={(isOpen) => !isOpen && setProductToEdit(null)}>
      <DialogContent>
        <form onSubmit={handleSubmitStock(onUpdateStockSubmit)}>
          <DialogHeader>
            <DialogTitle>Update Stock for {productToEdit?.name}</DialogTitle>
            <DialogDescription>
              Set the new stock quantity for this product. This will overwrite the current value.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Label htmlFor="edit-stock">Stock Quantity</Label>
            <Input id="edit-stock" type="number" {...registerStock('stock')} className="mt-2" />
            {stockErrors.stock && <p className="text-sm text-destructive mt-1">{stockErrors.stock.message}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setProductToEdit(null)}>Cancel</Button>
            <Button type="submit">Save Changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    </>
  );
}
