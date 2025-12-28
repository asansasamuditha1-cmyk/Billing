
'use client';
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword, updateProfile } from 'firebase/auth';
import { useUser, useFirestore, useDoc, useMemoFirebase, useAuth, updateDocumentNonBlocking, useStorage } from '@/firebase';
import { doc } from 'firebase/firestore';
import type { User as FirebaseUserType } from '@/docs/backend-types';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import Image from 'next/image';

import Header from '@/components/header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Barcode, History, User as UserIcon, LogOut, LayoutDashboard, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { signOut } from 'firebase/auth';
import { Progress } from '@/components/ui/progress';


const passwordSchema = z.object({
  currentPassword: z.string().min(1, { message: 'Current password is required.' }),
  newPassword: z.string().min(6, { message: 'New password must be at least 6 characters.' }),
  confirmPassword: z.string(),
}).refine(data => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

type PasswordFormValues = z.infer<typeof passwordSchema>;

export default function ProfilePage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const storage = useStorage();
  const { toast } = useToast();
  
  const [isPasswordLoading, setPasswordLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);


  const userDocQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const { data: userData, isLoading: isUserDocLoading } = useDoc<FirebaseUserType>(userDocQuery);

  const { register, handleSubmit, reset, formState: { errors } } = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
  });
  
  useEffect(() => {
    if (selectedFile) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewUrl(reader.result as string);
      };
      reader.readAsDataURL(selectedFile);
    } else {
      setPreviewUrl(null);
    }
  }, [selectedFile]);

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/login');
    }
  };

  const onSubmitPassword = async (data: PasswordFormValues) => {
    if (!user || !user.email) return;
    setPasswordLoading(true);

    try {
      const credential = EmailAuthProvider.credential(user.email, data.currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, data.newPassword);
      
      toast({
        title: 'Success',
        description: 'Your password has been updated.',
      });
      reset();

    } catch (error: any) {
      console.error(error);
      toast({
        variant: 'destructive',
        title: 'Error updating password',
        description: error.code === 'auth/wrong-password' 
            ? 'The current password you entered is incorrect.' 
            : 'An unexpected error occurred. Please try again.',
      });
    } finally {
      setPasswordLoading(false);
    }
  };
  
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0];
      // Basic validation
      if (!file.type.startsWith('image/')) {
        toast({ variant: 'destructive', title: 'Invalid File Type', description: 'Please select an image file.' });
        return;
      }
      if (file.size > 5 * 1024 * 1024) { // 5MB limit
         toast({ variant: 'destructive', title: 'File Too Large', description: 'Please select an image smaller than 5MB.' });
        return;
      }
      setSelectedFile(file);
    }
  };
  
  const handleSaveProfilePicture = async () => {
    if (!selectedFile || !user) return;
    
    setUploadProgress(0);
    const storageRef = ref(storage, `profile-pictures/${user.uid}/${selectedFile.name}`);
    const uploadTask = uploadBytesResumable(storageRef, selectedFile);
    
    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        setUploadProgress(progress);
      },
      (error) => {
        console.error("Upload failed", error);
        toast({ variant: 'destructive', title: 'Upload Failed', description: 'Could not upload profile picture. Please try again.' });
        setUploadProgress(null);
      },
      async () => {
        try {
            const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
            await updateProfile(user, { photoURL: downloadURL });
            
            // Also update the firestore user document if it exists
            if (userData) {
                const userDocRef = doc(firestore, 'users', user.uid);
                updateDocumentNonBlocking(userDocRef, { photoURL: downloadURL });
            }

            toast({ title: 'Success', description: 'Profile picture updated!' });
        } catch (error) {
            console.error("Failed to update profile", error);
            toast({ variant: 'destructive', title: 'Update Failed', description: 'Failed to save the new profile picture URL.' });
        } finally {
            setUploadProgress(null);
            setSelectedFile(null);
            setPreviewUrl(null);
        }
      }
    );
  };

  if (isUserLoading || !user || isUserDocLoading) {
    return <div className="flex h-screen items-center justify-center"><div>Loading...</div></div>;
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
                  <AvatarFallback>{userData?.firstName?.charAt(0) || user.email?.charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div>
                  <CardTitle className="text-xl">
                    {userData?.firstName || user.email?.split('@')[0]}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">{userData?.role || 'User'}</p>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 font-medium">
                 <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/dashboard')}>
                  <LayoutDashboard /> Dashboard
                </Button>
                 <Button variant="ghost" className="justify-start gap-2 text-primary bg-primary/10">
                  <UserIcon /> Profile
                </Button>
                <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/')}>
                  <Barcode /> Start Billing
                </Button>
                 <Button variant="ghost" className="justify-start gap-2" onClick={() => router.push('/dashboard/order-history')}>
                  <History /> Order History
                </Button>
                <Button variant="destructive" className="justify-start gap-2 mt-4" onClick={handleLogout}>
                  <LogOut /> Logout
                </Button>
              </CardContent>
            </Card>
          </aside>
          
          <div className="lg:col-span-9">
            <Tabs defaultValue="profile" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="profile">Profile</TabsTrigger>
                <TabsTrigger value="settings">Account Settings</TabsTrigger>
              </TabsList>
              <TabsContent value="profile">
                <Card>
                  <CardHeader>
                    <CardTitle>Your Profile</CardTitle>
                    <CardDescription>View and update your profile information.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="flex flex-col items-center space-y-4">
                        <div className="relative">
                            <Avatar className="h-32 w-32">
                               <AvatarImage src={previewUrl || user.photoURL || undefined} />
                                <AvatarFallback className="text-4xl">{userData?.firstName?.charAt(0) || user.email?.charAt(0).toUpperCase()}</AvatarFallback>
                            </Avatar>
                            <Button size="icon" className="absolute bottom-0 right-0 rounded-full" onClick={() => fileInputRef.current?.click()}>
                                <UploadCloud className="h-5 w-5"/>
                                <span className="sr-only">Change picture</span>
                            </Button>
                            <Input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept="image/*" />
                        </div>
                        
                        {selectedFile && (
                            <div className="w-full max-w-sm text-center">
                                <p className="text-sm text-muted-foreground truncate mb-2">{selectedFile.name}</p>
                                {uploadProgress !== null ? (
                                    <Progress value={uploadProgress} className="w-full" />
                                ) : (
                                    <div className="flex gap-2 justify-center">
                                        <Button onClick={handleSaveProfilePicture}>Save Picture</Button>
                                        <Button variant="outline" onClick={() => setSelectedFile(null)}>Cancel</Button>
                                    </div>
                                )}
                            </div>
                        )}
                        
                        <div className="text-center">
                            <p className="font-semibold text-2xl">{userData?.firstName} {userData?.lastName}</p>
                            <p className="text-muted-foreground">{userData?.username}</p>
                        </div>
                    </div>
                     <div className="space-y-4 pt-4 border-t">
                        <div className="flex items-center space-x-4">
                          <Label className="w-24 text-muted-foreground">First Name</Label>
                          <span>{userData?.firstName}</span>
                        </div>
                        <div className="flex items-center space-x-4">
                          <Label className="w-24 text-muted-foreground">Last Name</Label>
                          <span>{userData?.lastName}</span>
                        </div>
                        <div className="flex items-center space-x-4">
                          <Label className="w-24 text-muted-foreground">Email</Label>
                          <span>{userData?.email}</span>
                        </div>
                     </div>
                  </CardContent>
                </Card>
              </TabsContent>
              <TabsContent value="settings">
                <Card>
                  <CardHeader>
                    <CardTitle>Change Password</CardTitle>
                    <CardDescription>Update your password here. After saving, you will be logged out.</CardDescription>
                  </CardHeader>
                  <form onSubmit={handleSubmit(onSubmitPassword)}>
                  <CardContent className="space-y-6">
                      <div className="space-y-2">
                        <Label htmlFor="currentPassword">Current Password</Label>
                        <Input id="currentPassword" type="password" {...register('currentPassword')} disabled={isPasswordLoading} />
                        {errors.currentPassword && <p className="text-sm text-destructive">{errors.currentPassword.message}</p>}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="newPassword">New Password</Label>
                        <Input id="newPassword" type="password" {...register('newPassword')} disabled={isPasswordLoading} />
                        {errors.newPassword && <p className="text-sm text-destructive">{errors.newPassword.message}</p>}
                      </div>
                       <div className="space-y-2">
                        <Label htmlFor="confirmPassword">Confirm New Password</Label>
                        <Input id="confirmPassword" type="password" {...register('confirmPassword')} disabled={isPasswordLoading} />
                        {errors.confirmPassword && <p className="text-sm text-destructive">{errors.confirmPassword.message}</p>}
                      </div>
                  </CardContent>
                  <CardFooter>
                      <Button type="submit" disabled={isPasswordLoading}>
                        {isPasswordLoading ? 'Saving...' : 'Save Password'}
                      </Button>
                  </CardFooter>
                  </form>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </main>
    </div>
  );
}

    