import { expect, test } from "@playwright/test";
import {
	cadastrarLeitor,
	dadosUnicos,
	esperarSucesso,
	vigiarConsole,
} from "./dados.js";

test("cadastra, edita e exclui um leitor, com reload entre os passos", async ({
	page,
}) => {
	const { ana } = dadosUnicos();
	const errosDoConsole = vigiarConsole(page);
	const novoNome = `${ana.nome} Lima`;
	const linha = (nome) => page.getByRole("row").filter({ hasText: nome });

	await page.goto("/#/leitores");
	await cadastrarLeitor(page, ana);

	await page.reload();
	await expect(linha(ana.nome)).toContainText(ana.email);

	await page.getByRole("button", { name: `Editar ${ana.nome}` }).click();
	await page.getByLabel("Nome", { exact: true }).fill(novoNome);
	await page.getByRole("button", { name: "Salvar alterações" }).click();
	await esperarSucesso(page, "Leitor atualizado.");

	await page.reload();
	await expect(linha(novoNome)).toContainText(ana.email);

	// A exclusão pede confirmação na própria tela, sem caixa de diálogo do navegador
	await page.getByRole("button", { name: `Excluir ${novoNome}` }).click();
	await page.getByRole("button", { name: "Confirmar exclusão" }).click();
	await esperarSucesso(page, `${novoNome} foi excluído.`);

	// Espera a lista terminar de carregar: antes disso, "nenhuma linha" passaria à toa
	await page.reload();
	await expect(page.getByRole("heading", { name: "Leitores" })).toBeVisible();
	await expect(page.getByText("Carregando leitores...")).toHaveCount(0);
	await expect(linha(ana.email)).toHaveCount(0);
	expect(errosDoConsole).toEqual([]);
});
