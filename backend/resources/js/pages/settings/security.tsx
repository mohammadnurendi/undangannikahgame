import { Form, Head } from '@inertiajs/react';
import { LogOut, TriangleAlert } from 'lucide-react';
import { useRef } from 'react';
import SecurityController from '@/actions/App/Http/Controllers/Settings/SecurityController';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import type { Props as ManageTwoFactorProps } from '@/components/manage-two-factor';
import { GoogleMark } from '@/components/google-mark';
import ManageTwoFactor from '@/components/manage-two-factor';
import PasswordInput from '@/components/password-input';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { edit } from '@/routes/security';

// oxfmt-ignore
type Props = {
    passwordRules: string;
    mustChangePassword: boolean;
    authMethod: 'google' | 'password' | 'dev';
    hasPassword: boolean;
    googleEmail: string | null;
} &
    ManageTwoFactorProps;

export default function Security(props: Props) {
    const passwordInput = useRef<HTMLInputElement>(null);
    const currentPasswordInput = useRef<HTMLInputElement>(null);
    // Only sessions that signed in with a password must finish the password + TOTP steps.
    const viaPassword = props.authMethod === 'password';
    const pending = !viaPassword
        ? null
        : props.mustChangePassword
          ? 'Ganti kata sandi sementara terlebih dahulu.'
          : !props.twoFactorEnabled
            ? 'Aktifkan autentikasi dua faktor untuk membuka dashboard.'
            : null;
    const methodLabel = {
        google: 'Google',
        password: 'Kata sandi + 2FA',
        dev: 'Akun testing lokal (development)',
    }[props.authMethod];

    return (
        <>
            <Head title="Keamanan" />

            <h1 className="sr-only">Keamanan</h1>

            {pending && (
                <Alert>
                    <TriangleAlert aria-hidden="true" />
                    <AlertTitle>Langkah keamanan wajib</AlertTitle>
                    <AlertDescription>
                        {pending} Menu lain terbuka setelah kata sandi diganti
                        dan 2FA aktif.
                    </AlertDescription>
                </Alert>
            )}

            <div className="space-y-3">
                <Heading
                    variant="small"
                    title="Cara masuk"
                    description={`Sesi ini masuk dengan: ${methodLabel}.`}
                />
                <div className="flex items-center gap-3 rounded-md border border-border px-3 py-2.5 text-sm">
                    <GoogleMark className="size-5 shrink-0" />
                    {props.googleEmail ? (
                        <span>
                            Tertaut ke akun Google{' '}
                            <strong className="font-medium">
                                {props.googleEmail}
                            </strong>
                        </span>
                    ) : (
                        <span className="text-muted-foreground">
                            Belum tertaut. Masuk dengan Google memakai email
                            admin ini untuk menautkan.
                        </span>
                    )}
                </div>
            </div>

            {props.hasPassword ? (
                <div className="space-y-6">
                    <Heading
                        variant="small"
                        title="Ganti kata sandi"
                        description="Minimal 12 karakter. Gunakan kata sandi panjang dan acak dari pengelola kata sandi."
                    />

                    <Form
                        {...SecurityController.update.form()}
                        options={{ preserveScroll: true }}
                        resetOnError={[
                            'password',
                            'password_confirmation',
                            'current_password',
                        ]}
                        resetOnSuccess
                        onError={(errors) => {
                            if (errors.password) {
                                passwordInput.current?.focus();
                            }

                            if (errors.current_password) {
                                currentPasswordInput.current?.focus();
                            }
                        }}
                        className="space-y-6"
                    >
                        {({ errors, processing }) => (
                            <>
                                <div className="grid gap-2">
                                    <Label htmlFor="current_password">
                                        Kata sandi saat ini
                                    </Label>
                                    <PasswordInput
                                        id="current_password"
                                        ref={currentPasswordInput}
                                        name="current_password"
                                        className="mt-1 block w-full"
                                        autoComplete="current-password"
                                    />
                                    <InputError
                                        message={errors.current_password}
                                    />
                                </div>

                                <div className="grid gap-2">
                                    <Label htmlFor="password">
                                        Kata sandi baru
                                    </Label>
                                    <PasswordInput
                                        id="password"
                                        ref={passwordInput}
                                        name="password"
                                        className="mt-1 block w-full"
                                        autoComplete="new-password"
                                        passwordrules={props.passwordRules}
                                    />
                                    <InputError message={errors.password} />
                                </div>

                                <div className="grid gap-2">
                                    <Label htmlFor="password_confirmation">
                                        Ulangi kata sandi baru
                                    </Label>
                                    <PasswordInput
                                        id="password_confirmation"
                                        name="password_confirmation"
                                        className="mt-1 block w-full"
                                        autoComplete="new-password"
                                        passwordrules={props.passwordRules}
                                    />
                                    <InputError
                                        message={errors.password_confirmation}
                                    />
                                </div>

                                <Button
                                    disabled={processing}
                                    data-test="update-password-button"
                                >
                                    Simpan kata sandi
                                </Button>
                            </>
                        )}
                    </Form>
                </div>
            ) : (
                <div className="space-y-2">
                    <Heading
                        variant="small"
                        title="Login cadangan (kata sandi + 2FA)"
                        description="Tidak aktif untuk akun ini. Login cukup dengan Google."
                    />
                    <p className="text-sm text-muted-foreground">
                        Bila perlu cadangan (misalnya akses Google hilang),
                        developer dapat menerbitkan kata sandi sementara lewat
                        perintah admin:reset-password.
                    </p>
                </div>
            )}

            {props.hasPassword && !props.mustChangePassword && (
                <ManageTwoFactor
                    canManageTwoFactor={props.canManageTwoFactor}
                    requiresConfirmation={props.requiresConfirmation}
                    twoFactorEnabled={props.twoFactorEnabled}
                />
            )}

            <div className="space-y-4">
                <Heading
                    variant="small"
                    title="Sesi aktif"
                    description="Akhiri semua sesi bila perangkat hilang atau kamu curiga akun dipakai orang lain."
                />
                <Dialog>
                    <DialogTrigger asChild>
                        <Button variant="outline">
                            <LogOut />
                            Keluar dari semua perangkat
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogTitle>Keluar dari semua perangkat?</DialogTitle>
                        <DialogDescription>
                            Semua sesi admin milikmu, termasuk di browser ini,
                            akan diakhiri. Kamu perlu masuk lagi dengan kata
                            sandi dan kode 2FA.
                        </DialogDescription>
                        <DialogFooter className="gap-2">
                            <DialogClose asChild>
                                <Button variant="secondary">Batal</Button>
                            </DialogClose>
                            <Form
                                {...SecurityController.destroySessions.form()}
                            >
                                {({ processing }) => (
                                    <Button
                                        variant="destructive"
                                        disabled={processing}
                                        data-test="revoke-sessions-button"
                                    >
                                        Ya, keluar dari semua
                                    </Button>
                                )}
                            </Form>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
        </>
    );
}

Security.layout = {
    breadcrumbs: [{ title: 'Keamanan', href: edit() }],
};
