import { expect } from "@playwright/test";

export const API_URL = process.env.E2E_API_URL ?? "http://localhost:8000";

// ISBN-13 válido (978 + 9 dígitos + dígito verificador), diferente a cada execução para
// o teste poder rodar de novo no mesmo banco sem esbarrar no seed. Os 9 dígitos são os
// segundos do carimbo, que só se repetem depois de uns 30 anos
export function isbnDoCarimbo(carimbo) {
	const segundos = Math.floor(carimbo / 1000) % 1_000_000_000;
	const base = `978${String(segundos).padStart(9, "0")}`;
	const soma = [...base].reduce(
		(total, digito, posicao) => total + Number(digito) * (posicao % 2 ? 3 : 1),
		0,
	);
	return `${base}${(10 - (soma % 10)) % 10}`;
}

export function dadosUnicos() {
	const carimbo = Date.now();
	const leitor = (nome) => ({
		nome: `E2E ${nome} ${carimbo}`,
		email: `e2e.${nome.toLowerCase()}.${carimbo}@exemplo.com`,
	});
	return {
		livro: {
			titulo: `E2E Livro ${carimbo}`,
			autor: "Autora E2E",
			isbn: isbnDoCarimbo(carimbo),
			ano: "2024",
		},
		ana: leitor("Ana"),
		bruno: leitor("Bruno"),
		carla: leitor("Carla"),
	};
}

// Escolhe no select a opção que contém o texto. O rótulo da opção muda com a
// disponibilidade ("(1 disponível)"), então a busca é por trecho, não pelo texto exato
export async function escolher(page, rotulo, texto) {
	const select = page.getByLabel(rotulo, { exact: true });
	const opcao = select.locator("option", { hasText: texto });
	await expect(opcao).toHaveCount(1);
	await select.selectOption(await opcao.getAttribute("value"));
}

// Junta os erros do console e as exceções da página durante o teste. O Chromium registra
// toda resposta 4xx como erro de rede, então o 409 esperado do teste não conta
export function vigiarConsole(page) {
	const erros = [];
	page.on("pageerror", (erro) => erros.push(erro.message));
	page.on("console", (mensagem) => {
		const texto = mensagem.text();
		if (mensagem.type() === "error" && !texto.includes("status of 409")) {
			erros.push(texto);
		}
	});
	return erros;
}

export async function esperarSucesso(page, texto) {
	await expect(page.getByRole("status")).toHaveText(texto);
}

export async function cadastrarLeitor(page, { nome, email }) {
	const campoNome = page.getByLabel("Nome", { exact: true });
	await campoNome.fill(nome);
	await page.getByLabel("E-mail", { exact: true }).fill(email);
	await page.getByRole("button", { name: "Cadastrar leitor" }).click();
	// A mensagem é igual para todo cadastro, então só ela não prova que este terminou:
	// o formulário volta vazio e a linha nova aparece depois que a API respondeu
	await esperarSucesso(page, "Leitor cadastrado.");
	await expect(campoNome).toHaveValue("");
	await expect(page.getByRole("row").filter({ hasText: email })).toHaveCount(1);
}
