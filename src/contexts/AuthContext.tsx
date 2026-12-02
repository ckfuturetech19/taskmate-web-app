import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile as firebaseUpdateProfile,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { setSessionHint } from '@/lib/sessionHint';
import { auth, db, googleProvider } from '@/lib/firebase';
import { formatFirebaseError } from '@/lib/authErrors';
import { fcmService } from '@/services/fcmService';
// [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from '@/services/apiService';

export interface User {
  id: string;
  uid: string;
  email: string;
  name: string;
  displayName: string;
  photoURL?: string | null;
  isPro: boolean;
  isAdmin: boolean;
  proStartDate?: string;
  proEndDate?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, name: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (data: { name?: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

const buildAppUser = (
  firebaseUser: FirebaseUser,
  overrides?: Partial<User>
): User => {
  const fallbackName =
    overrides?.name ||
    firebaseUser.displayName ||
    firebaseUser.email?.split('@')[0] ||
    'User';

  return {
    id: firebaseUser.uid,
    uid: firebaseUser.uid,
    email: firebaseUser.email || '',
    name: fallbackName,
    displayName: overrides?.displayName || fallbackName,
    photoURL: overrides?.photoURL ?? firebaseUser.photoURL ?? null,
    isPro: overrides?.isPro ?? false,
    isAdmin: overrides?.isAdmin ?? false,
    proStartDate: overrides?.proStartDate,
    proEndDate: overrides?.proEndDate,
  };
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Handle Google redirect fallback result if popup was blocked
    getRedirectResult(auth).catch((error) => {
      console.error('Redirect sign-in error:', error);
    });

    // Clear any stale legacy JWT state so old interceptors/tokens don't linger
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // const storedUser = localStorage.getItem('user');
    // const token = localStorage.getItem('token');

    const unsubscribe = onAuthStateChanged(
      auth,
      async (firebaseUser: FirebaseUser | null) => {
        setSessionHint(!!firebaseUser);
        if (!firebaseUser) {
          setUser(null);
          setLoading(false);
          return;
        }

        // Set user immediately so authentication never blocks on Firestore/FCM
        const baseUser = buildAppUser(firebaseUser);
        setUser(baseUser);
        setLoading(false);

        // Best-effort sync with Firestore user_profiles
        try {
          const userProfileRef = doc(db, 'user_profiles', firebaseUser.uid);
          const profileSnap = await getDoc(userProfileRef);

          if (profileSnap.exists()) {
            const data = profileSnap.data();
            const resolvedName =
              data.name ||
              data.displayName ||
              firebaseUser.displayName ||
              baseUser.name;

            setUser(
              buildAppUser(firebaseUser, {
                name: resolvedName,
                displayName: data.displayName || resolvedName,
                photoURL: data.photoURL ?? firebaseUser.photoURL ?? null,
                isPro: Boolean(data.isPro),
                isAdmin: Boolean(data.isAdmin),
                proStartDate: data.proStartDate,
                proEndDate: data.proEndDate,
              })
            );
          } else {
            await setDoc(
              userProfileRef,
              {
                uid: firebaseUser.uid,
                email: firebaseUser.email || '',
                name: baseUser.name,
                displayName: baseUser.displayName,
                photoURL: firebaseUser.photoURL || null,
                isPro: false,
                isAdmin: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }
        } catch (firestoreError) {
          console.warn('Firestore profile sync skipped:', firestoreError);
        }

        // Best-effort FCM registration if notification permission is already granted
        fcmService
          .initialize()
          .then((ok) => {
            if (ok && 'Notification' in window && Notification.permission === 'granted') {
              fcmService.requestPermissionAndSaveToken(firebaseUser.uid);
            }
          })
          .catch((err) => console.warn('FCM initialization skipped:', err));
      },
      (error) => {
        console.error('Firebase auth state error:', error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
  // useEffect(() => {
  //   const handleRefresh = () => {
  //     console.log('🔄 Refreshing profile due to external request...');
  //     refreshProfile();
  //   };
  //   window.addEventListener('auth-refresh-required', handleRefresh);
  //   return () => window.removeEventListener('auth-refresh-required', handleRefresh);
  // }, []);
  //
  // const refreshProfile = async () => {
  //   try {
  //     const response = await api.get('/auth/me');
  //     if (response.data) {
  //       const updatedUser = response.data;
  //       setUser(updatedUser);
  //       localStorage.setItem('user', JSON.stringify(updatedUser));
  //       if (updatedUser.id) {
  //         fcmService.initialize().then(() => {
  //           fcmService.requestPermissionAndSaveToken(updatedUser.id);
  //         });
  //       }
  //     }
  //   } catch (error) {
  //     console.error('Error refreshing profile:', error);
  //   }
  // };

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);

      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.post('/auth/google', { idToken });
      // const { token, user } = response.data;
      // localStorage.setItem('token', token);
      // localStorage.setItem('user', JSON.stringify(user));
      // setUser(user);
    } catch (error: any) {
      console.error('Error signing in with Google:', error);

      if (error?.code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectError: any) {
          console.error('Redirect sign-in failed:', redirectError);
          throw new Error(formatFirebaseError(redirectError));
        }
      }

      throw new Error(formatFirebaseError(error));
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);

      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.post('/auth/login', { email, password });
      // const { token, user } = response.data;
      // localStorage.setItem('token', token);
      // localStorage.setItem('user', JSON.stringify(user));
      // setUser(user);
    } catch (error: any) {
      console.error('Error signing in with email:', error);
      throw new Error(formatFirebaseError(error));
    }
  };

  const signUpWithEmail = async (email: string, password: string, name: string) => {
    try {
      const trimmedName = name.trim();
      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);

      if (credential.user && trimmedName) {
        await firebaseUpdateProfile(credential.user, { displayName: trimmedName });

        try {
          await setDoc(
            doc(db, 'user_profiles', credential.user.uid),
            {
              uid: credential.user.uid,
              email: credential.user.email || email.trim(),
              name: trimmedName,
              displayName: trimmedName,
              photoURL: credential.user.photoURL || null,
              isPro: false,
              isAdmin: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (firestoreError) {
          console.warn('Could not save initial Firestore profile:', firestoreError);
        }

        setUser(
          buildAppUser(credential.user, {
            name: trimmedName,
            displayName: trimmedName,
          })
        );
      }

      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.post('/auth/register', { email, password, name });
      // const { token, user } = response.data;
      // localStorage.setItem('token', token);
      // localStorage.setItem('user', JSON.stringify(user));
      // setUser(user);
    } catch (error: any) {
      console.error('Error signing up with email:', error);
      throw new Error(formatFirebaseError(error));
    }
  };

  const resetPassword = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (error: any) {
      console.error('Error sending password reset email:', error);
      throw new Error(formatFirebaseError(error));
    }
  };

  // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
  // const sendOTP = async (email: string) => {
  //   try {
  //     await api.post('/auth/send-otp', { email });
  //   } catch (error: any) {
  //     console.error('Error sending OTP:', error);
  //     throw new Error(error.response?.data?.error || 'Failed to send OTP');
  //   }
  // };
  //
  // const verifyOTP = async (email: string, otp: string, name?: string) => {
  //   try {
  //     const response = await api.post('/auth/verify-otp', { email, otp, name });
  //     const { token, user } = response.data;
  //     localStorage.setItem('token', token);
  //     localStorage.setItem('user', JSON.stringify(user));
  //     setUser(user);
  //   } catch (error: any) {
  //     console.error('Error verifying OTP:', error);
  //     throw new Error(error.response?.data?.error || 'Failed to verify OTP');
  //   }
  // };

  const signOut = async () => {
    try {
      if (user?.id) {
        // Push-token cleanup is best effort. It must never block signing out: when the
        // connection is slow or offline this Firestore call can hang, leaving the user stuck.
        await Promise.race([
          fcmService.deleteToken(user.id).catch(() => undefined),
          new Promise((resolve) => setTimeout(resolve, 3000)),
        ]);
      }

      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // if (user) {
      //   await api.post('/auth/logout');
      // }

      await firebaseSignOut(auth);
    } catch (error: any) {
      console.error('Error signing out:', error);
      throw new Error(formatFirebaseError(error));
    } finally {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setUser(null);
    }
  };

  const updateProfile = async (data: { name?: string }) => {
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('You must be signed in to update your profile.');
      }

      const nextName = data.name?.trim();
      if (nextName) {
        await firebaseUpdateProfile(currentUser, { displayName: nextName });

        try {
          await setDoc(
            doc(db, 'user_profiles', currentUser.uid),
            {
              name: nextName,
              displayName: nextName,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (firestoreError) {
          console.warn('Could not persist profile update to Firestore:', firestoreError);
        }

        setUser((prev) =>
          prev
            ? { ...prev, name: nextName, displayName: nextName }
            : buildAppUser(currentUser, { name: nextName, displayName: nextName })
        );
      }

      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.put('/users/profile', data);
      // if (response.data) {
      //   const updatedUser = response.data.user || response.data;
      //   setUser(updatedUser);
      //   localStorage.setItem('user', JSON.stringify(updatedUser));
      // }
    } catch (error: any) {
      console.error('Error updating profile:', error);
      throw new Error(formatFirebaseError(error));
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        signOut,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
