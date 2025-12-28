"use client";

import React, { useState, useMemo, useEffect, useRef } from 'react';
import Image from 'next/image';
import {
  Barcode, PlusCircle, MinusCircle, Trash2, X, TicketPercent,
  Banknote, CreditCard, Smartphone, Printer, RotateCw, ShoppingCart, Info, ShoppingBag, Download, Coins, Package, Camera
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useToast } from "@/hooks/use-toast";
import { type Product } from '@/lib/products';
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useCollection, useFirestore, useMemoFirebase, useUser, addDocumentNonBlocking } from '@/firebase';
import { collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Alert, AlertTitle, AlertDescription } from './ui/alert';

export type CartItem = Product & { quantity: number };

type Transaction = {
  id?: string;
  userId: string;
  items: CartItem[];
  subtotal: number;
  discountAmount: number;
  total: number;
  paymentMethod: string;
  createdAt: any;
  cashTendered?: number;
  changeDue?: number;
};

// Define BarcodeDetector type if it's not available in the default TS lib
declare global {
  interface Window {
    BarcodeDetector: any;
  }
}


export default function BillingSystem() {
  const { user } = useUser();
  const firestore = useFirestore();
  const productsQuery = useMemoFirebase(() => firestore ? collection(firestore, 'products') : null, [firestore]);
  const { data: products, isLoading: productsLoading } = useCollection<Product>(productsQuery);
  
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountInput, setDiscountInput] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState({ type: 'percentage', value: 0 });
  const [view, setView] = useState<'billing' | 'receipt'>('billing');
  const [lastTransaction, setLastTransaction] = useState<Transaction | null>(null);
  const [isPaymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'credit' | 'mobile' | null>(null);
  const [cashTendered, setCashTendered] = useState<number | null>(null);
  const { toast } = useToast();
  const [manualProductId, setManualProductId] = useState<string | null>(null);
  const [manualQuantity, setManualQuantity] = useState(1);
  const [barcodeInputValue, setBarcodeInputValue] = useState('');
  const [isCameraScannerOpen, setCameraScannerOpen] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [isBarcodeDetectorSupported, setBarcodeDetectorSupported] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  const animationFrameId = useRef<number>();
  const [barcodeDetector, setBarcodeDetector] = useState<any>(null);

  const selectedProductInfo = useMemo(() => {
    if (!manualProductId || !products) return null;
    return products.find(p => p.id === manualProductId) || null;
  }, [manualProductId, products]);

  const remainingStock = useMemo(() => {
    if (!selectedProductInfo) return null;
    const itemInCart = cart.find(item => item.id === selectedProductInfo.id);
    const dbStock = selectedProductInfo.stock;
    const cartQuantity = itemInCart?.quantity || 0;
    return dbStock - cartQuantity;
  }, [selectedProductInfo, cart]);

  const availableStockForSelection = useMemo(() => {
    if (!selectedProductInfo) return null;
    return selectedProductInfo.stock;
  }, [selectedProductInfo]);

  useEffect(() => {
    if ('BarcodeDetector' in window) {
      setBarcodeDetector(new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'] }));
    } else {
      setBarcodeDetectorSupported(false);
    }
  }, []);

  const detectBarcode = async () => {
    if (videoRef.current && videoRef.current.readyState === 4 && barcodeDetector) {
      try {
        const barcodes = await barcodeDetector.detect(videoRef.current);
        if (barcodes.length > 0) {
          const barcodeValue = barcodes[0].rawValue;
          if (addToCart(barcodeValue, 1)) {
            setCameraScannerOpen(false); // Close dialog on successful scan
          }
        }
      } catch (error) {
        console.error('Barcode detection failed:', error);
      }
    }
    // Continue scanning
    if (isCameraScannerOpen) {
       animationFrameId.current = requestAnimationFrame(detectBarcode);
    }
  };

  useEffect(() => {
    if (isCameraScannerOpen) {
      const getCameraPermission = async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          setHasCameraPermission(true);
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        } catch (error) {
          console.error('Error accessing camera:', error);
          setHasCameraPermission(false);
          toast({
            variant: 'destructive',
            title: 'Camera Access Denied',
            description: 'Please enable camera permissions in your browser settings to use this feature.',
          });
        }
      };
      getCameraPermission();
    } else {
      // Stop camera stream and scanning when dialog is closed
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
        videoRef.current.srcObject = null;
      }
       if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    }

    return () => {
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  }, [isCameraScannerOpen, toast]);

  useEffect(() => {
    if (isCameraScannerOpen && hasCameraPermission && barcodeDetector) {
      detectBarcode();
    }
     return () => {
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  }, [isCameraScannerOpen, hasCameraPermission, barcodeDetector]);


  const addToCart = (productId: string, quantity: number) => {
    if (!products) return;
    const productToAdd = products.find(p => p.id === productId);
    if (!productToAdd) {
        toast({ title: "Product not found", variant: "destructive" });
        return false;
    }

    const existingItem = cart.find(item => item.id === productId);
    const currentQuantityInCart = existingItem ? existingItem.quantity : 0;
    const requestedTotalQuantity = currentQuantityInCart + quantity;

    if (requestedTotalQuantity > productToAdd.stock) {
        toast({
            title: "Insufficient Stock",
            description: `Only ${productToAdd.stock} ${productToAdd.unit} of ${productToAdd.name} available.`,
            variant: "destructive",
        });
        return false;
    }

    if (existingItem) {
        setCart(prevCart => prevCart.map(item =>
            item.id === productId ? { ...item, quantity: item.quantity + quantity } : item
        ));
    } else {
        setCart(prevCart => [...prevCart, { ...productToAdd, quantity }]);
    }
    
    toast({
        title: "Item Added",
        description: `${quantity} ${productToAdd.unit} of ${productToAdd.name} has been added to the cart.`,
    });
    return true;
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInputValue) return;
    if (addToCart(barcodeInputValue, 1)) {
        setBarcodeInputValue('');
    }
  };


  const handleAddProductManually = () => {
    if (!manualProductId) {
      toast({
        title: "No Product Selected",
        description: "Please select a product to add.",
        variant: "destructive",
      });
      return;
    }
    if (manualQuantity <= 0) {
      toast({
        title: "Invalid Quantity",
        description: "Please enter a quantity greater than 0.",
        variant: "destructive",
      });
      return;
    }
    addToCart(manualProductId, manualQuantity);
    setManualQuantity(1);
  };


  const updateQuantity = (productId: string, newQuantity: number) => {
    const productInCart = cart.find(item => item.id === productId);
    if (!productInCart) return;
  
    const productInfo = products?.find(p => p.id === productId);
    if (!productInfo) return;
  
    if (newQuantity > productInfo.stock) {
      toast({
        title: "Insufficient Stock",
        description: `Only ${productInfo.stock} ${productInfo.unit} of ${productInfo.name} available.`,
        variant: "destructive",
      });
      return;
    }
  
    if (newQuantity <= 0) {
      setCart(prevCart => prevCart.filter(item => item.id !== productId));
      toast({
        title: "Item Removed",
        description: `${productInCart.name} has been removed from the cart.`,
        variant: "destructive"
      });
    } else {
      setCart(prevCart =>
        prevCart.map(item =>
          item.id === productId ? { ...item, quantity: newQuantity } : item
        )
      );
    }
  };

  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }, [cart]);

  const discountAmount = useMemo(() => {
    if (appliedDiscount.type === 'percentage') {
      return subtotal * (appliedDiscount.value / 100);
    }
    return 0;
  }, [subtotal, appliedDiscount]);

  const total = useMemo(() => subtotal - discountAmount, [subtotal, discountAmount]);

  const handleApplyDiscount = () => {
    const value = parseFloat(discountInput);
    if (!isNaN(value) && value >= 0 && value <= 100) {
      setAppliedDiscount({ type: 'percentage', value });
      toast({
        title: "Discount Applied",
        description: `${value}% discount has been successfully applied.`,
        variant: 'default',
      });
    } else {
      toast({
        title: "Invalid Discount",
        description: "Please enter a percentage between 0 and 100.",
        variant: "destructive",
      });
    }
  };

  const changeDue = useMemo(() => {
    if (cashTendered === null || cashTendered < total) return 0;
    return cashTendered - total;
  }, [cashTendered, total]);

  const processPayment = async (method: 'cash' | 'credit' | 'mobile') => {
     if (cart.length === 0) {
        toast({ title: "Empty Cart", variant: "destructive" });
        return;
    }

    if(method === 'cash'){
        setPaymentMethod('cash');
        return;
    }
    
    await finalizeTransaction(method);
  };
  
  const finalizeTransaction = async (method: string) => {
    if (!user || !firestore || !products) return;
    
    if(method.toLowerCase() === 'cash' && (cashTendered === null || cashTendered < total)) {
        toast({ title: "Invalid Cash Amount", description: "Cash tendered must be greater than or equal to the total.", variant: "destructive" });
        return;
    }

    for (const item of cart) {
        const liveProduct = products.find(p => p.id === item.id);
        if (!liveProduct || item.quantity > liveProduct.stock) {
            toast({
                title: "Stock Changed",
                description: `Someone just bought ${item.name}. Only ${liveProduct?.stock || 0} left. Please adjust the cart.`,
                variant: "destructive"
            });
            setPaymentDialogOpen(false);
            resetPaymentState();
            return;
        }
    }


    const transactionData: Transaction = {
      userId: user.uid,
      items: cart,
      subtotal,
      discountAmount,
      total,
      paymentMethod: method,
      createdAt: serverTimestamp(),
      ...(method.toLowerCase() === 'cash' && {
          cashTendered: cashTendered!,
          changeDue: changeDue
      })
    };
    
    const transactionsRef = collection(firestore, 'transactions');
    addDocumentNonBlocking(transactionsRef, transactionData);

    cart.forEach(item => {
        const productRef = doc(firestore, 'products', item.id);
        const productData = products.find(p => p.id === item.id);
        if (productData) {
            const newStock = productData.stock - item.quantity;
            updateDoc(productRef, { stock: newStock });
        }
    });

    setLastTransaction(transactionData);
    setView('receipt');
    setPaymentDialogOpen(false);
    resetPaymentState();
  };

  const resetPaymentState = () => {
    setPaymentMethod(null);
    setCashTendered(null);
  }
  
  const handleNewSale = () => {
    setCart([]);
    setDiscountInput("");
    setAppliedDiscount({ type: 'percentage', value: 0 });
    setView('billing');
    setLastTransaction(null);
    setManualProductId(null);
    setManualQuantity(1);
  };
  
  const handlePrint = () => {
    window.print();
  };
  
 const handleSaveAsPdf = async () => {
    const element = receiptRef.current;
    if (!element) return;
    
    const html2pdf = (await import('html2pdf.js')).default;

    const options = {
      margin:       0.5,
      filename:     `receipt-${Date.now()}.pdf`,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2 },
      jsPDF:        { unit: 'in', format: 'letter', orientation: 'portrait' }
    };

    html2pdf().from(element).set(options).save();
  };

  if (view === 'receipt' && lastTransaction) {
    return (
      <div className="printable-area">
        <div ref={receiptRef}>
          <Card className="max-w-md mx-auto my-8 printable-receipt">
            <CardHeader>
              <CardTitle className="text-center text-2xl font-bold text-primary">Receipt</CardTitle>
              <p className="text-center text-sm text-muted-foreground">{new Date().toLocaleString()}</p>
            </CardHeader>
            <CardContent className="px-4">
              <p className="text-center font-semibold mb-4">SwiftPay Checkout</p>
              <Separator className="my-2" />
              <ScrollArea className="h-48">
                {lastTransaction.items.map(item => (
                  <div key={item.id} className="flex justify-between items-center py-1 text-sm">
                    <div>
                      <p className="font-medium">{item.name}</p>
                      <p className="text-muted-foreground">{item.quantity} {item.unit} x Rs.{item.price.toFixed(2)}</p>
                    </div>
                    <p>Rs.{(item.quantity * item.price).toFixed(2)}</p>
                  </div>
                ))}
              </ScrollArea>
              <Separator className="my-2" />
              <div className="space-y-1 text-sm">
                <div className="flex justify-between"><span>Subtotal</span><span>Rs.{lastTransaction.subtotal.toFixed(2)}</span></div>
                {lastTransaction.discountAmount > 0 && <div className="flex justify-between text-green-400"><span>Discount</span><span>-Rs.{lastTransaction.discountAmount.toFixed(2)}</span></div>}
              </div>
              <Separator className="my-2" />
              <div className="flex justify-between font-bold text-lg"><span>Total</span><span>Rs.{lastTransaction.total.toFixed(2)}</span></div>
              <Separator className="my-2" />

              {lastTransaction.paymentMethod.toLowerCase() === 'cash' && (
                <div className="space-y-1 text-sm">
                   <div className="flex justify-between"><span>Cash Tendered</span><span>Rs.{lastTransaction.cashTendered?.toFixed(2) || '0.00'}</span></div>
                   <div className="flex justify-between"><span>Change Due</span><span>Rs.{lastTransaction.changeDue?.toFixed(2) || '0.00'}</span></div>
                  <Separator className="my-2" />
                </div>
              )}

              <p className="text-center text-sm">Paid with: {lastTransaction.paymentMethod}</p>
              <p className="text-center text-xs mt-4">Thank you for shopping with us!</p>
            </CardContent>
          </Card>
        </div>
        <Card className="max-w-md mx-auto no-print">
            <CardFooter className="flex justify-center gap-2 p-4">
              <Button onClick={handlePrint}><Printer className="mr-2" /> Print</Button>
              <Button onClick={handleSaveAsPdf}><Download className="mr-2" /> Save as PDF</Button>
              <Button variant="outline" onClick={handleNewSale}><RotateCw className="mr-2" /> New Sale</Button>
            </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3">
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShoppingCart /> Current Bill
              </CardTitle>
            </CardHeader>
            <CardContent>
              {cart.length === 0 ? (
                <div className="text-center text-muted-foreground py-16 flex flex-col items-center gap-4">
                  <Info className="w-12 h-12" />
                  <p className="font-medium">Your cart is empty</p>
                  <p className="text-sm">Use the scanner or add an item manually to begin.</p>
                </div>
              ) : (
                <ScrollArea className="h-[calc(100vh-22rem)]">
                  <div className="space-y-4 pr-4">
                    {cart.map(item => (
                      <div key={item.id} className="flex items-center gap-4 animate-in fade-in-20 slide-in-from-left-4">
                        <Avatar className="h-12 w-12 rounded-md">
                          <AvatarImage src={item.imageUrl} alt={item.name} data-ai-hint={item.imageHint} />
                          <AvatarFallback className="rounded-md">{item.name.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1">
                          <p className="font-semibold">{item.name}</p>
                          <p className="text-sm text-muted-foreground">Rs.{item.price.toFixed(2)} / {item.unit}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => updateQuantity(item.id, item.quantity - 1)}><MinusCircle className="w-4 h-4" /></Button>
                          <span className="font-medium w-6 text-center">{item.quantity}</span>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => updateQuantity(item.id, item.quantity + 1)}><PlusCircle className="w-4 h-4" /></Button>
                        </div>
                        <p className="font-semibold w-20 text-right">Rs.{(item.price * item.quantity).toFixed(2)}</p>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive/70 hover:text-destructive" onClick={() => updateQuantity(item.id, 0)}><Trash2 className="w-4 h-4" /></Button>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><Barcode /> Scan Item</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                <form onSubmit={handleBarcodeSubmit}>
                    <Label htmlFor="barcode-input">Barcode Scanner Input</Label>
                    <Input 
                        id="barcode-input"
                        placeholder="Scan or type barcode..."
                        value={barcodeInputValue}
                        onChange={(e) => setBarcodeInputValue(e.target.value)}
                        disabled={productsLoading}
                        autoFocus
                    />
                </form>
                <p className="text-center text-xs text-muted-foreground">OR</p>
                <Button variant="outline" className="w-full" onClick={() => setCameraScannerOpen(true)}>
                    <Camera className="mr-2" /> Use Camera
                </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ShoppingBag /> Manual Entry</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="product-select">Product</Label>
                <Select value={manualProductId || ""} onValueChange={setManualProductId}>
                  <SelectTrigger id="product-select" disabled={productsLoading}>
                    <SelectValue placeholder={productsLoading ? "Loading products..." : "Select a product"} />
                  </SelectTrigger>
                  <SelectContent>
                    {products?.map(product => (
                      <SelectItem key={product.id} value={product.id} disabled={product.stock === 0}>
                        {product.name} ({product.stock} {product.unit} left)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              {remainingStock !== null && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Package className="h-4 w-4" />
                    <span>{remainingStock} {selectedProductInfo?.unit} remaining</span>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="quantity-input">Quantity {selectedProductInfo ? `(${selectedProductInfo.unit})` : ''}</Label>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => setManualQuantity(q => Math.max(1, q - 1))}>
                    <MinusCircle className="w-4 h-4" />
                  </Button>
                  <Input
                    id="quantity-input"
                    type="number"
                    value={manualQuantity}
                    onChange={e => setManualQuantity(parseFloat(e.target.value) || 1)}
                    className="text-center"
                    min="1"
                    step={selectedProductInfo?.unit === 'units' ? '1' : '0.1'}
                  />
                  <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => setManualQuantity(q => q + 1)}>
                    <PlusCircle className="w-4 h-4" />
                  </Button>
                </div>
              </div>
              <Button className="w-full" onClick={handleAddProductManually} disabled={productsLoading || !manualProductId}>Add to Cart</Button>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader>
              <CardTitle>Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  placeholder="Discount %"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="flex-1"
                />
                <Button onClick={handleApplyDiscount} variant="secondary" className="bg-accent/20 text-accent-foreground hover:bg-accent/30">
                  <TicketPercent className="mr-2 h-4 w-4" /> Apply
                </Button>
              </div>
              <Separator />
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span>Subtotal</span><span className="font-medium">Rs.{subtotal.toFixed(2)}</span></div>
                {discountAmount > 0 && <div className="flex justify-between text-green-400"><span>Discount ({appliedDiscount.value}%)</span><span className="font-medium">-Rs.{discountAmount.toFixed(2)}</span></div>}
              </div>
              <Separator />
              <div className="flex justify-between text-xl font-bold"><span>Total</span><span>Rs.{total.toFixed(2)}</span></div>
            </CardContent>
            <CardFooter>
              <Button size="lg" className="w-full" onClick={() => setPaymentDialogOpen(true)} disabled={cart.length === 0}>Complete Sale</Button>
            </CardFooter>
          </Card>
        </div>
      </div>

      <Dialog open={isCameraScannerOpen} onOpenChange={setCameraScannerOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Scan Barcode</DialogTitle>
                <DialogDescription>
                    Point your camera at a product barcode.
                </DialogDescription>
            </DialogHeader>
            <div className="relative w-full aspect-video bg-black rounded-md overflow-hidden">
                <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
                {hasCameraPermission === false && (
                    <div className="absolute inset-0 flex items-center justify-center p-4">
                        <Alert variant="destructive">
                            <AlertTitle>Camera Access Denied</AlertTitle>
                            <AlertDescription>
                                Please allow camera access in your browser settings to use this feature.
                            </AlertDescription>
                        </Alert>
                    </div>
                )}
                 {hasCameraPermission === true && (
                     <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-3/4 h-1/2 border-4 border-dashed border-primary/50 rounded-lg" />
                    </div>
                )}
            </div>
             {!isBarcodeDetectorSupported && (
                <Alert variant="destructive">
                    <AlertTitle>Barcode Scanner Not Supported</AlertTitle>
                    <AlertDescription>
                        Your browser does not support the Barcode Detection API. Please use a different browser or the manual input field.
                    </AlertDescription>
                </Alert>
             )}
        </DialogContent>
      </Dialog>

      <Dialog open={isPaymentDialogOpen} onOpenChange={(isOpen) => {
        if (!isOpen) {
          setPaymentDialogOpen(false);
          resetPaymentState();
        } else {
          setPaymentDialogOpen(true);
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Process Payment</DialogTitle>
            <DialogDescription>Select a payment method to complete the transaction.</DialogDescription>
          </DialogHeader>

          {!paymentMethod ? (
            <>
              <div className="text-center py-4">
                <p className="text-sm text-muted-foreground">Total Amount Due</p>
                <p className="text-4xl font-bold">Rs.{total.toFixed(2)}</p>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <Button variant="outline" className="flex-col h-20" onClick={() => processPayment('cash')}>
                  <Banknote className="h-6 w-6 mb-1" /> Cash
                </Button>
                <Button variant="outline" className="flex-col h-20" onClick={() => processPayment('credit')}>
                  <CreditCard className="h-6 w-6 mb-1" /> Credit Card
                </Button>
                <Button variant="outline" className="flex-col h-20" onClick={() => processPayment('mobile')}>
                  <Smartphone className="h-6 w-6 mb-1" /> Mobile
                </Button>
              </div>
            </>
          ) : (
            <div className="space-y-4 pt-4">
              <div className="text-center">
                  <p className="text-sm text-muted-foreground">Total Due</p>
                  <p className="text-3xl font-bold">Rs.{total.toFixed(2)}</p>
              </div>
              <div className="space-y-2">
                  <Label htmlFor="cash-tendered">Cash Tendered</Label>
                  <div className="relative">
                      <Coins className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                      <Input
                          id="cash-tendered"
                          type="number"
                          placeholder="0.00"
                          className="pl-10 text-lg"
                          value={cashTendered ?? ""}
                          onChange={(e) => setCashTendered(e.target.value ? parseFloat(e.target.value) : null)}
                          autoFocus
                      />
                  </div>
              </div>
              {cashTendered !== null && cashTendered >= total && (
                <div className="text-center bg-green-100 dark:bg-green-900/50 p-3 rounded-md">
                    <p className="text-sm text-green-700 dark:text-green-300">Change Due</p>
                    <p className="text-2xl font-bold text-green-800 dark:text-green-200">Rs.{changeDue.toFixed(2)}</p>
                </div>
              )}
               {cashTendered !== null && cashTendered < total && (
                <div className="text-center bg-red-100 dark:bg-red-900/50 p-3 rounded-md">
                    <p className="text-sm text-red-700 dark:text-red-300">Insufficient Amount</p>
                </div>
              )}
              <Button 
                className="w-full" 
                onClick={() => finalizeTransaction('Cash')}
                disabled={cashTendered === null || cashTendered < total}
              >
                Finalize Sale
              </Button>
              <Button variant="link" className="w-full" onClick={resetPaymentState}>
                Back to Payment Methods
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
