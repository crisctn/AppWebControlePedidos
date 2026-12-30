-- Campos do cardápio. "descricao" segue sendo o nome do produto; "detalhes" é o texto que o app mostra como Descrição.
ALTER TABLE produtos ADD COLUMN categoria TEXT NOT NULL DEFAULT '' CHECK (length(categoria) <= 60);
ALTER TABLE produtos ADD COLUMN tamanho TEXT NOT NULL DEFAULT '' CHECK (length(tamanho) <= 40);
ALTER TABLE produtos ADD COLUMN detalhes TEXT NOT NULL DEFAULT '' CHECK (length(detalhes) <= 500);
