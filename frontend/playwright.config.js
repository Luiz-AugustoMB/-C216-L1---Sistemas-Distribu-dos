import { defineConfig, devices } from "@playwright/test";

// Os testes rodam contra a stack do compose de verdade (frontend, API e banco), por
// isso não há webServer aqui: quem sobe tudo antes é o make e2e
export default defineConfig({
	testDir: "./tests/e2e",
	// Um worker só: os testes gravam no mesmo banco e um não pode atrapalhar o outro
	workers: 1,
	// No CI uma segunda tentativa cobre instabilidade da máquina; localmente a falha aparece de cara
	retries: process.env.CI ? 1 : 0,
	// O fluxo da fila passa por cinco telas; numa máquina carregada chegou a 40s
	timeout: 90_000,
	// Cada tela busca os dados na API depois do reload. Com a máquina carregada isso
	// passou dos 5s padrão do expect e o teste falhou sem haver erro na tela
	expect: { timeout: 15_000 },
	reporter: [["list"], ["html", { open: "never" }]],
	use: {
		baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173",
		trace: "retain-on-failure",
	},
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
