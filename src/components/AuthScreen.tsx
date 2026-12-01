import React, { useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { Loader2, LogOut, Mail, RefreshCw } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

interface AuthScreenProps {
  unverifiedUser: User | null;
  onVerified: () => void;
}

function translateAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'Bu e-posta adresi ile daha önce kayıt olunmuş. Giriş yapmayı deneyin.';
    case 'auth/invalid-email':
      return 'Lütfen geçerli bir e-posta adresi girin.';
    case 'auth/weak-password':
      return 'Şifreniz en az 6 karakter olmalıdır.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-posta adresi veya şifre hatalı.';
    case 'auth/too-many-requests':
      return 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.';
    case 'auth/popup-closed-by-user':
      return 'Google giriş penceresi kapatıldı.';
    case 'auth/popup-blocked':
      return 'Tarayıcı açılır pencereyi engelledi. Lütfen popup izni verin.';
    case 'auth/operation-not-allowed':
      return 'E-posta/Şifre ile giriş henüz Firebase Console üzerinden etkinleştirilmemiş. Lütfen Authentication > Sign-in method bölümünden Email/Password sağlayıcısını aktif edin veya Google ile giriş yapın.';
    default:
      return err instanceof Error ? err.message : 'Kimlik doğrulama başarısız.';
  }
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  unverifiedUser,
  onVerified,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogleAuth = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        await sendEmailVerification(cred.user);
        setInfo(
          'Hesabınız oluşturuldu. E-posta adresinize gönderilen doğrulama bağlantısına tıklayın.'
        );
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!email.trim()) {
      setError('Şifre sıfırlama bağlantısı için önce e-posta adresinizi yazın.');
      return;
    }
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo('Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.');
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!unverifiedUser) return;
    setLoading(true);
    setError(null);
    try {
      await unverifiedUser.reload();
      if (auth.currentUser?.emailVerified) {
        onVerified();
      } else {
        setError(
          'E-posta henüz doğrulanmamış görünüyor. Lütfen gelen kutunuzdaki veya spam klasöründeki bağlantıya tıklayın.'
        );
      }
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser) return;
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      await sendEmailVerification(unverifiedUser);
      setInfo('Doğrulama e-postası yeniden gönderildi.');
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  if (unverifiedUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-5">
          <div className="space-y-1">
            <div className="font-display text-lg font-bold text-slate-900">
              HesapDefteri
            </div>
            <h1 className="text-base font-semibold text-slate-900">
              E-posta Doğrulaması Bekleniyor
            </h1>
            <p className="text-sm text-slate-600">
              <strong className="text-slate-900">{unverifiedUser.email}</strong> adresine
              bir doğrulama bağlantısı gönderildi. Güvenliğiniz için devam etmeden önce
              e-postanızı doğrulayın.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {error}
            </div>
          )}
          {info && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-700">
              {info}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={handleCheckVerification}
              className="w-full h-10 inline-flex items-center justify-center gap-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              E-postamı Doğruladım, Devam Et
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handleResendVerification}
              className="w-full h-10 inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50"
            >
              <Mail className="w-4 h-4" />
              Doğrulama Mailini Tekrar Gönder
            </button>

            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <LogOut className="w-3.5 h-3.5" />
              Çıkış Yap / Farklı Hesap Kullan
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 sm:p-7 space-y-6">
        <div className="space-y-1.5">
          <div className="font-display text-xl font-bold tracking-tight text-slate-900">
            HesapDefteri
          </div>
          <p className="text-sm text-slate-500">
            Satış-alış, çoklu dövizli cari takip, PDF ekstre ve tekliflerinize tüm cihazlardan erişin.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg border border-slate-200/70">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setInfo(null);
            }}
            className={`py-2 text-xs font-medium rounded-md transition-colors ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Giriş Yap
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
              setInfo(null);
            }}
            className={`py-2 text-xs font-medium rounded-md transition-colors ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kayıt Ol
          </button>
        </div>

        {/* Google Sign-In / Sign-Up */}
        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleAuth}
          className="w-full h-10 inline-flex items-center justify-center gap-2.5 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-50"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
            />
          </svg>
          {mode === 'register' ? 'Google ile Kayıt Ol' : 'Google ile Giriş Yap'}
        </button>

        <div className="relative flex items-center">
          <div className="flex-1 border-t border-slate-200" />
          <span className="px-3 text-xs text-slate-400">veya e-posta ile</span>
          <div className="flex-1 border-t border-slate-200" />
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 leading-relaxed">
            {error}
          </div>
        )}
        {info && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-700 leading-relaxed">
            {info}
          </div>
        )}

        <form onSubmit={handleEmailSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Ad Soyad / Firma Adı
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Örn: Ahmet Yılmaz"
                className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              E-posta Adresi
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ornek@firma.com"
              className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-700">
                Şifre
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={handleResetPassword}
                  className="text-[11px] font-medium text-blue-600 hover:underline"
                >
                  Şifremi Unuttum
                </button>
              )}
            </div>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="En az 6 karakter"
              className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 inline-flex items-center justify-center gap-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'register' ? 'E-posta ile Kayıt Ol' : 'E-posta ile Giriş Yap'}
          </button>
        </form>
      </div>
    </div>
  );
};
