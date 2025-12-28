
import { PlaceHolderImages } from './placeholder-images';

export type Product = {
  id: string;
  name: string;
  price: number;
  barcode: string;
  stock: number;
  imageUrl: string;
  imageHint: string;
  unit: 'units' | 'kg' | 'liters';
};

// This is now a fallback and for type definition, data will be fetched from firestore
export const products: Product[] = [
  { id: '1', name: 'Organic Apples', price: 2.99, barcode: '10001', stock: 150, imageUrl: '', imageHint: '', unit: 'kg' },
  { id: '2', name: 'Whole Wheat Bread', price: 3.49, barcode: '10002', stock: 80, imageUrl: '', imageHint: '', unit: 'units' },
  { id: '3', name: 'Free-Range Eggs (12ct)', price: 4.99, barcode: '10003', stock: 60, imageUrl: '', imageHint: '', unit: 'units' },
  { id: '4', name: 'Organic Milk (1 Gal)', price: 5.29, barcode: '10004', stock: 40, imageUrl: '', imageHint: '', unit: 'liters' },
  { id: '5', name: 'Cheddar Cheese Block', price: 6.99, barcode: '10005', stock: 75, imageUrl: '', imageHint: '', unit: 'kg' },
  { id: '6', name: 'Avocado', price: 1.99, barcode: '10006', stock: 200, imageUrl: '', imageHint: '', unit: 'units' },
  { id: '7', name: 'Ground Coffee (1lb)', price: 12.99, barcode: '10007', stock: 50, imageUrl: '', imageHint: '', unit: 'kg' },
  { id: '8', name: 'Pasta (Spaghetti)', price: 1.49, barcode: '10008', stock: 120, imageUrl: '', imageHint: '', unit: 'units' },
  { id: '9', name: 'Tomato Sauce Jar', price: 2.79, barcode: '10009', stock: 90, imageUrl: '', imageHint: '', unit: 'units' },
  { id: '10', name: 'Bananas (per lb)', price: 0.79, barcode: '10010', stock: 300, imageUrl: '', imageHint: '', unit: 'kg' },
].map(p => {
  const imageData = PlaceHolderImages.find(img => img.id === p.id);
  return {
    ...p,
    imageUrl: imageData?.imageUrl || `https://picsum.photos/seed/${p.id}/100/100`,
    imageHint: imageData?.imageHint || 'placeholder'
  };
});
