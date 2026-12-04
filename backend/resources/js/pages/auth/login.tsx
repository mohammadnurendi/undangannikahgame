import { Form, Head, usePage } from '@inertiajs/react';
import { ChevronDown, FlaskConical, TriangleAlert } from 'lucide-react';
import { GoogleMark } from '@/components/google-mark';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { redirect as googleRedirect } from '@/routes/google';
import { store } from '@/routes/login';

type Props = {
    status?: string;
    googleEnabled: boolean;
    devLogin: string | null;
};

export default function Login({ status, googleEnabled, devLogin }: Props) {
    const { errors } = usePage<{ errors: Record<string, string> }>().props;
    const notice = errors.google ?? errors.dev;

    return (
        <>
            <Head title="Masuk" />

            <div className="flex flex-col gap-5">
                {status && (
                    <p
                        role="status"
                        className="rounded-md border border-border bg-muted px-3 py-2 text-center text-sm"
                    >
                        {status}
                    </p>
                )}
                {notice && (
                    <p
                        role="alert"
                        className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                    >
                        <TriangleAlert
                            className="mt-0.5 size-4 shrink-0"
                            aria-hidden="true"
                        />
                        {notice}
                    </p>
                )}

                {googleEnabled ? (
                    <Button
                        asChild
                        variant="outline"
                        size="lg"
                        className="h-11 w-full gap-3 bg-card text-[15px] font-medium shadow-xs"
                    >
                        <a href={googleRedirect().url} data-test="google-login">
                            <GoogleMark className="size-5" />
                            Masuk dengan Google
                        </a>
                    </Button>
                ) : (
                    <p className="rounded-md border border-dashed border-border px-3 py-3 text-center text-sm text-muted-foreground">
                        Login Google belum dikonfigurasi di server ini. Lihat
                        panduan GOOGLE_OAUTH.md.
                    </p>
                )}

                {devLogin && (
                    <Form
                        action="/admin/dev-login"
                        method="post"
                        className="rounded-md border border-sky-600/30 bg-sky-600/5 p-3"
                    >
                        <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-sky-800 dark:text-sky-300">
                            <FlaskConical
                                className="size-3.5"
                                aria-hidden="true"
                            />
                            Hanya development lokal
                        </p>
                        <Button
                            type="submit"
                            variant="secondary"
                            className="w-full"
                            data-test="dev-login"
                        >
                            Masuk sebagai akun testing
                        </Button>
                        <p className="mt-1.5 truncate text-center text-xs text-muted-foreground">
                            {devLogin}
                        </p>
                    </Form>
                )}

                <p className="text-center text-xs text-muted-foreground">
                    Hanya akun Google milik Rifqi, Nadzhifah, dan developer yang
                    terdaftar yang dapat masuk. Akun lain akan ditolak.
                </p>

                <details className="group rounded-md border border-border">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-sm text-muted-foreground hover:text-foreground focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                        Masuk dengan kata sandi + 2FA (cadangan)
                        <ChevronDown
                            className="size-4 transition-transform group-open:rotate-180"
                            aria-hidden="true"
                        />
                    </summary>
                    <Form
                        {...store.form()}
                        resetOnSuccess={['password']}
                        className="grid gap-4 border-t border-border p-3"
                    >
                        {({ processing, errors: formErrors }) => (
                            <>
                                <div className="grid gap-2">
                                    <Label htmlFor="email">Email</Label>
                                    <Input
                                        id="email"
                                        type="email"
                                        name="email"
                                        required
                                        autoComplete="username"
                                        placeholder="nama@contoh.com"
                                    />
                                    <InputError message={formErrors.email} />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="password">Kata sandi</Label>
                                    <PasswordInput
                                        id="password"
                                        name="password"
                                        required
                                        autoComplete="current-password"
                                        placeholder="Kata sandi"
                                    />
                                    <InputError message={formErrors.password} />
                                </div>
                                <Button
                                    type="submit"
                                    className="w-full"
                                    disabled={processing}
                                    data-test="login-button"
                                >
                                    {processing && <Spinner />}
                                    Masuk
                                </Button>
                                <p className="text-xs text-muted-foreground">
                                    Hanya untuk admin yang diberi kata sandi
                                    cadangan. Setelah kata sandi, kode 2FA tetap
                                    diminta.
                                </p>
                            </>
                        )}
                    </Form>
                </details>
            </div>
        </>
    );
}

Login.layout = {
    title: 'Masuk ke dashboard',
    description: 'Dashboard pernikahan Rifqi & Nadzhifah.',
};
