<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <link rel="icon" href="data:,">
    <title>Checkout simulasi · MODE UJI</title>
    <style>
        :root { color-scheme: light dark; --bg: #faf7f2; --fg: #2b2520; --card: #fff; --line: #e5ddd2; --warn: #9a3412; --warn-bg: #ffedd5; }
        @media (prefers-color-scheme: dark) { :root { --bg: #1c1917; --fg: #f5f5f4; --card: #292524; --line: #44403c; --warn: #fdba74; --warn-bg: #431407; } }
        * { box-sizing: border-box; }
        body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px; background: var(--bg); color: var(--fg); font: 16px/1.5 system-ui, sans-serif; }
        main { width: 100%; max-width: 420px; background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 24px; }
        .badge { display: block; padding: 10px 12px; border-radius: 10px; background: var(--warn-bg); color: var(--warn); font-weight: 700; text-align: center; letter-spacing: .02em; }
        h1 { font-size: 1.25rem; margin: 20px 0 4px; }
        .amount { font-size: 2rem; font-weight: 700; margin: 0 0 4px; font-variant-numeric: tabular-nums; }
        p { margin: 0 0 16px; }
        form { display: grid; gap: 10px; margin-top: 20px; }
        button { min-height: 48px; border-radius: 10px; border: 1px solid var(--line); background: transparent; color: inherit; font: inherit; cursor: pointer; }
        button[value=paid] { background: #166534; border-color: #166534; color: #fff; font-weight: 600; }
        button:focus-visible { outline: 3px solid #2563eb; outline-offset: 2px; }
        small { display: block; margin-top: 16px; opacity: .75; }
    </style>
</head>
<body>
<main>
    <strong class="badge" role="status">MODE UJI · tidak ada uang sungguhan</strong>
    <h1>Checkout simulasi</h1>
    <p class="amount">Rp{{ number_format($gift->amount, 0, ',', '.') }}</p>
    <p>Pesanan <code>{{ $gift->provider_order_id }}</code> · status sekarang: <strong>{{ $gift->status }}</strong></p>
    <form method="post" action="/mock-checkout/{{ $gift->provider_order_id }}">
        @csrf
        <button type="submit" name="status" value="paid">Bayar (simulasi berhasil)</button>
        <button type="submit" name="status" value="failed">Simulasikan gagal</button>
        <button type="submit" name="status" value="expired">Simulasikan kedaluwarsa</button>
        <button type="submit" name="status" value="refunded">Simulasikan refund</button>
    </form>
    <small>Halaman ini hanya ada di pengembangan lokal. Status dikirim lewat notifikasi bertanda tangan, lalu server memeriksa ulang ke provider simulasi.</small>
</main>
</body>
</html>
