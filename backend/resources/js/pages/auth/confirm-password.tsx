import { Form, Head, usePage } from '@inertiajs/react';
import { TriangleAlert } from 'lucide-react';
import { GoogleMark } from '@/components/google-mark';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { confirm as googleConfirm } from '@/routes/google';
import { store } from '@/routes/password/confirm';

type Props = {
    hasPassword: boolean;
    googleLinked: boolean;
    devConfirm: boolean;
};

/** Step-up re-authentication before sensitive actions (exports, ending sessions, later: bank changes). */
export default function ConfirmPassword({
    hasPassword,
    googleLinked,
    devConfirm,
}: Props) {
    const { errors } = usePage<{ errors: Record<string, string> }>().props;

    return (
        <>
            <Head title="Konfirmasi ulang" />

            <div className="flex flex-col gap-5">
                {errors.google && (
                    <p
                        role="alert"
                        className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                    >
                        <TriangleAlert
                            className="mt-0.5 size-4 shrink-0"
                            aria-hidden="true"
                        />
                        {errors.google}
                    </p>
                )}

                {googleLinked && (
                    <Button
                        asChild
                        variant="outline"
                        size="lg"
                        className="h-11 w-full gap-3 bg-card text-[15px] font-medium shadow-xs"
                    >
                        <a
                            href={googleConfirm().url}
                            data-test="google-confirm"
                        >
                            <GoogleMark className="size-5" />
                            Konfirmasi dengan Google
                        </a>
                    </Button>
                )}

                {devConfirm && (
                    <Form action="/admin/dev-login/confirm" method="post">
                        <Button
                            type="submit"
                            variant="secondary"
                            className="w-full"
                            data-test="dev-confirm"
                        >
                            Konfirmasi akun testing (development)
                        </Button>
                    </Form>
                )}

                {hasPassword && (
                    <Form
                        {...store.form()}
                        resetOnSuccess={['password']}
                        className={
                            googleLinked
                                ? 'border-t border-border pt-5'
                                : undefined
                        }
                    >
                        {({ processing, errors: formErrors }) => (
                            <div className="space-y-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="password">
                                        {googleLinked
                                            ? 'Atau dengan kata sandi cadangan'
                                            : 'Kata sandi'}
                                    </Label>
                                    <PasswordInput
                                        id="password"
                                        name="password"
                                        placeholder="Kata sandi"
                                        autoComplete="current-password"
                                        autoFocus={!googleLinked}
                                    />
                                    <InputError message={formErrors.password} />
                                </div>
                                <Button
                                    className="w-full"
                                    variant={
                                        googleLinked ? 'secondary' : 'default'
                                    }
                                    disabled={processing}
                                    data-test="confirm-password-button"
                                >
                                    {processing && <Spinner />}
                                    Konfirmasi dengan kata sandi
                                </Button>
                            </div>
                        )}
                    </Form>
                )}

                {!googleLinked && !hasPassword && !devConfirm && (
                    <p className="rounded-md border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
                        Akun ini belum punya cara konfirmasi ulang. Masuk ulang
                        dengan Google, atau minta developer mengaktifkan kata
                        sandi cadangan.
                    </p>
                )}
            </div>
        </>
    );
}

ConfirmPassword.layout = {
    title: 'Konfirmasi ulang',
    description:
        'Tindakan ini sensitif. Buktikan sekali lagi bahwa ini memang kamu.',
};
