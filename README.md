# Trading Platform Prototype

Indian markets trading platform prototype by [@snehal1ug](https://github.com/snehal1ug): F&O 218 stocks, Options OI Radar (Buyer/Seller), Expiry Day Max Pain auto-correct, Straddle/Strangle Pressure Mapping, Greeks watcher, Pivot chart, Risk:Reward buyer/seller, Heatmap, Bulls vs Bears, Indian/Global indices, Global/India impact news, AI Agent, Pine Script library, Paper Trading, Trade Logs, 5-year Testing Build, Broker Connect, Validation & Security.

## Status
Prototype / paper trading only. Market data simulated/seeded until live broker feed connected. Backtest results model-simulated until NSE bhavcopy Data Vault loaded. Not financial advice.

## Brokers planned
Zerodha, Kotak, Fyers, Upstox, mStock, Dhan, Groww. Read-only default, live orders locked.

## AI providers planned
Gemini, OpenRouter, DeepSeek + OpenAI-compatible providers with fallback.

## Security
Never commit API keys, broker passwords, PIN, TOTP secrets, tokens, or .env files.

## Roadmap
- [ ] Standalone React frontend rebuild
- [ ] Backend + database
- [ ] NSE bhavcopy Data Vault 2021-2026
- [ ] Upstox/Dhan live data connector
- [ ] Real 5-year backtest
- [ ] Mobile layout density fix
