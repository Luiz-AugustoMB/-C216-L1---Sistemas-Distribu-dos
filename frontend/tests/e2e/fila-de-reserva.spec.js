import { expect, test } from "@playwright/test";
import {
	API_URL,
	cadastrarLeitor,
	dadosUnicos,
	escolher,
	esperarSucesso,
	vigiarConsole,
} from "./dados.js";

test("empréstimo, fila de reserva e retirada pelo reservado, com os dados persistidos", async ({
	page,
	request,
}) => {
	const { livro, ana, bruno, carla } = dadosUnicos();
	const errosDoConsole = vigiarConsole(page);

	// 1. Livro com um exemplar e três leitores
	await page.goto("/#/livros");
	// exact: "Título" sozinho também casaria com "Buscar por título ou autor"
	await page.getByLabel("Título", { exact: true }).fill(livro.titulo);
	await page.getByLabel("Autor", { exact: true }).fill(livro.autor);
	await page.getByLabel("ISBN", { exact: true }).fill(livro.isbn);
	await page.getByLabel("Ano", { exact: true }).fill(livro.ano);
	await page.getByLabel("Exemplares", { exact: true }).fill("1");
	await page.getByRole("button", { name: "Cadastrar livro" }).click();
	await esperarSucesso(page, "Livro cadastrado.");

	await page.goto("/#/leitores");
	for (const leitor of [ana, bruno, carla]) {
		await cadastrarLeitor(page, leitor);
	}

	// 2. Ana leva o único exemplar
	await page.goto("/#/emprestimos");
	await escolher(page, "Livro", livro.titulo);
	await escolher(page, "Leitor", ana.nome);
	await page.getByRole("button", { name: "Emprestar" }).click();
	await esperarSucesso(page, "Empréstimo registrado.");

	// 3. Bruno entra na fila
	await page.goto("/#/reservas");
	await escolher(page, "Livro", livro.titulo);
	await escolher(page, "Leitor", bruno.nome);
	await page.getByRole("button", { name: "Entrar na fila" }).click();
	await esperarSucesso(page, "Leitor entrou na fila de reserva.");

	// 4. Depois de recarregar, tudo continua lá: a tela lê de novo do banco
	await page.reload();
	const reservaBruno = page
		.getByRole("row")
		.filter({ hasText: livro.titulo })
		.filter({ hasText: bruno.nome });
	await expect(reservaBruno).toContainText("Posição 1 na fila");

	await page.goto("/#/emprestimos");
	await page.reload();
	await expect(
		page
			.getByRole("row")
			.filter({ hasText: livro.titulo })
			.filter({ hasText: ana.nome }),
	).toContainText("Ativo");

	await page.goto("/#/livros");
	await page.reload();
	await expect(
		page.getByRole("row").filter({ hasText: livro.titulo }),
	).toContainText("0/1");

	// E também direto na API, sem passar pela tela
	const livros = await (
		await request.get(`${API_URL}/livros`, { params: { busca: livro.titulo } })
	).json();
	expect(livros).toHaveLength(1);
	expect(livros[0]).toMatchObject({
		isbn: livro.isbn,
		emprestados: 1,
		tamanho_fila: 1,
	});
	const emprestimos = await (
		await request.get(`${API_URL}/emprestimos`, {
			params: { livro_id: livros[0].id },
		})
	).json();
	expect(emprestimos.map((item) => [item.leitor.nome, item.status])).toEqual([
		[ana.nome, "ativo"],
	]);
	const reservas = await (
		await request.get(`${API_URL}/reservas`, {
			params: { livro_id: livros[0].id },
		})
	).json();
	expect(reservas.map((item) => [item.leitor.nome, item.status])).toEqual([
		[bruno.nome, "na_fila"],
	]);

	// 5. A devolução da Ana separa o exemplar para o Bruno
	await page.goto("/#/emprestimos");
	await page
		.getByRole("button", { name: `Devolver ${livro.titulo} de ${ana.nome}` })
		.click();
	await esperarSucesso(page, "Devolução registrada.");

	await page.goto("/#/reservas");
	await expect(reservaBruno).toContainText(`Separado para ${bruno.nome} até `);

	// 6. A Carla não consegue levar o exemplar guardado para o Bruno
	await page.goto("/#/emprestimos");
	await escolher(page, "Livro", livro.titulo);
	await escolher(page, "Leitor", carla.nome);
	await page.getByRole("button", { name: "Emprestar" }).click();
	await expect(page.getByRole("alert")).toHaveText(
		`Não há exemplar disponível de "${livro.titulo}". O leitor pode entrar na fila de reserva.`,
	);

	// 7. O Bruno retira o exemplar e a reserva dele fica concluída
	await escolher(page, "Livro", livro.titulo);
	await escolher(page, "Leitor", bruno.nome);
	await page.getByRole("button", { name: "Emprestar" }).click();
	await esperarSucesso(page, "Empréstimo registrado.");

	await page.goto("/#/reservas");
	await expect(reservaBruno).toContainText("Concluída");
	await expect(reservaBruno.getByRole("button")).toHaveCount(0);

	// Nenhum bloqueio de CORS nem erro de JavaScript durante o fluxo inteiro
	expect(errosDoConsole).toEqual([]);
});
