DROP DATABASE if EXISTS evolua;
CREATE DATABASE evolua;
USE evolua;

CREATE TABLE instituicao (
    idInstituicao INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(100) NOT NULL,
    logo MEDIUMBLOB,
    cnpj VARCHAR(14) UNIQUE,
    uf VARCHAR(2),
    cidade VARCHAR(100),
    dataCadastro DATE,
    ativo TINYINT NOT NULL
);

CREATE TABLE codigos (
    idCodigo INT PRIMARY KEY AUTO_INCREMENT,
    codigo VARCHAR(10) UNIQUE,
    criadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expiraEm DATETIME NOT NULL DEFAULT(CURRENT_TIMESTAMP + INTERVAL 7 DAY),
    ativo TINYINT DEFAULT 1,
    fkInstituicao int,
    CONSTRAINT fkCodigosInstituicao
		FOREIGN KEY (fkInstituicao) REFERENCES instituicao(idInstituicao)
);

CREATE TABLE cargo (
    idCargo INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(45)
);

CREATE TABLE usuario (
    idUsuario INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    senha VARCHAR(255) NOT NULL,
    ativo TINYINT NOT NULL,
    imagem VARCHAR(100),
    fkInstituicao INT NOT NULL,
    fkCargo INT NOT NULL,
    CONSTRAINT fkUsuarioInstituicao
        FOREIGN KEY (fkInstituicao) REFERENCES instituicao(idInstituicao),
    CONSTRAINT fkUsuarioCargo
        FOREIGN KEY (fkCargo) REFERENCES cargo(idCargo)
);

CREATE TABLE configuracao (
    fkUsuario INT PRIMARY KEY,
    fotoPerfil MEDIUMBLOB,
    modoEscuro TINYINT DEFAULT 0,
    tamanhoFonte INT DEFAULT 16,
    CONSTRAINT fkConfiguracaoUsuario
        FOREIGN KEY (fkUsuario) REFERENCES usuario(idUsuario)
);

CREATE TABLE importacao (
    idImportacao INT PRIMARY KEY AUTO_INCREMENT,
    nomeArquivo VARCHAR(255),
    dataImportacao DATE,
    fkUsuario INT NOT NULL,
    CONSTRAINT fkImportacaoUsuario
        FOREIGN KEY (fkUsuario) REFERENCES usuario(idUsuario)
);

CREATE TABLE info_curso (
    idInfoCurso INT PRIMARY KEY AUTO_INCREMENT,
    ano INT,
    nomeCurso VARCHAR(150),
    tipoGrauAcademico VARCHAR(45),
    tipoModalidadeEnsino VARCHAR(45),
    tipoNivelAcademico VARCHAR(45),
    fkImportacao INT NOT NULL,
    CONSTRAINT fkInfoCursoImportacao
        FOREIGN KEY (fkImportacao) REFERENCES importacao(idImportacao)
);

CREATE TABLE anotacao (
    idAnotacao INT PRIMARY KEY AUTO_INCREMENT,
    titulo VARCHAR(150) NOT NULL,
    dataAnotacao DATE NOT NULL,
    texto TEXT NOT NULL,
    fkInfoCurso INT NULL,
    fkUsuario INT NOT NULL,
    CONSTRAINT fk_anotacao_info_curso
        FOREIGN KEY (fkInfoCurso) REFERENCES info_curso(idInfoCurso),
    CONSTRAINT fk_anotacao_usuario
        FOREIGN KEY (fkUsuario) REFERENCES usuario(idUsuario)
);

CREATE TABLE info_matriculas (
    idInfoMatriculas INT PRIMARY KEY AUTO_INCREMENT,
    fkInfoCurso INT NOT NULL,
    CONSTRAINT fkInfoMatriculasInfoCurso
        FOREIGN KEY (fkInfoCurso) REFERENCES info_curso(idInfoCurso)
);

CREATE TABLE quantidade_matriculas_idade (
    idQuantidadeMatriculasIdade INT PRIMARY KEY AUTO_INCREMENT,
    matriculas0a17 INT,
    matriculas18a24 INT,
    matriculas25a29 INT,
    matriculas30a34 INT,
    matriculas35a39 INT,
    matriculas40a49 INT,
    matriculas50a59 INT,
    matriculas60Mais INT,
    fkInfoMatriculas INT NOT NULL,
    CONSTRAINT fkQuantidadeMatriculasIdadeInfoMatriculas
        FOREIGN KEY (fkInfoMatriculas) REFERENCES info_matriculas(idInfoMatriculas)
);

CREATE TABLE quantidade_matriculas_raca (
    idQuantidadeMatriculasRaca INT PRIMARY KEY AUTO_INCREMENT,
    branca INT,
    preta INT,
    parda INT,
    amarela INT,
    indigena INT,
    naoDeclarada INT,
    fkInfoMatriculas INT NOT NULL,
    CONSTRAINT fkQuantidadeMatriculasRacaInfoMatriculas
        FOREIGN KEY (fkInfoMatriculas) REFERENCES info_matriculas(idInfoMatriculas)
);

CREATE TABLE quantidade_matriculas_sexo (
    idQuantidadeMatriculasSexo INT PRIMARY KEY AUTO_INCREMENT,
    feminino INT,
    masculino INT,
    fkInfoMatriculas INT NOT NULL,
    CONSTRAINT fkQuantidadeMatriculasSexoInfoMatriculas
        FOREIGN KEY (fkInfoMatriculas) REFERENCES info_matriculas(idInfoMatriculas)
);

CREATE TABLE quantidade_matriculas_turno (
    idQuantidadeMatriculasTurno INT PRIMARY KEY AUTO_INCREMENT,
    diurno INT,
    noturno INT,
    fkInfoMatriculas INT NOT NULL,
    CONSTRAINT fkQuantidadeMatriculasTurnoInfoMatriculas
        FOREIGN KEY (fkInfoMatriculas) REFERENCES info_matriculas(idInfoMatriculas)
);

CREATE TABLE quantidade_matriculas_outros (
    idQuantidadeMatriculasOutros INT PRIMARY KEY AUTO_INCREMENT,
    estrangeiro INT,
    financiamento INT,
    deficiencia INT,
    alunosApoioSocial INT,
    quantidadeAlunosSituacaoTrancada INT,
    fkInfoMatriculas INT NOT NULL,
    CONSTRAINT fkQuantidadeMatriculasOutrosInfoMatriculas
        FOREIGN KEY (fkInfoMatriculas) REFERENCES info_matriculas(idInfoMatriculas)
);

CREATE TABLE quantidade_matriculas_rede (
    idQuantidadeMatriculasRede INT PRIMARY KEY AUTO_INCREMENT,
    redePublica INT,
    redePrivada INT,
    fkInfoMatriculas INT NOT NULL,
    CONSTRAINT fkQuantidadeMatriculasRedeInfoMatriculas
        FOREIGN KEY (fkInfoMatriculas) REFERENCES info_matriculas(idInfoMatriculas)
);

CREATE TABLE info_concluintes (
    idInfoConcluintes INT PRIMARY KEY AUTO_INCREMENT,
    fkInfoCurso INT NOT NULL,
    CONSTRAINT fkInfoConcluintesInfoCurso
        FOREIGN KEY (fkInfoCurso) REFERENCES info_curso(idInfoCurso)
);

CREATE TABLE quantidade_concluintes_idade (
    idQuantidadeConcluintesIdade INT PRIMARY KEY AUTO_INCREMENT,
    concluintes0a17 INT,
    concluintes18a24 INT,
    concluintes25a29 INT,
    concluintes30a34 INT,
    concluintes35a39 INT,
    concluintes40a49 INT,
    concluintes50a59 INT,
    concluintes60Mais INT,
    fkInfoConcluintes INT NOT NULL,
    CONSTRAINT fkQuantidadeConcluintesIdadeInfoConcluintes
        FOREIGN KEY (fkInfoConcluintes) REFERENCES info_concluintes(idInfoConcluintes)
);

CREATE TABLE quantidade_concluintes_outros (
    idQuantidadeConcluintesOutros INT PRIMARY KEY AUTO_INCREMENT,
    estrangeiro INT,
    financiamento INT,
    deficiencia INT,
    fkInfoConcluintes INT NOT NULL,
    CONSTRAINT fkQuantidadeConcluintesOutrosInfoConcluintes
        FOREIGN KEY (fkInfoConcluintes) REFERENCES info_concluintes(idInfoConcluintes)
);

CREATE TABLE quantidade_concluintes_raca (
    idQuantidadeConcluintesRaca INT PRIMARY KEY AUTO_INCREMENT,
    branca INT,
    preta INT,
    parda INT,
    amarela INT,
    indigena INT,
    corNaoDeclarada INT,
    fkInfoConcluintes INT NOT NULL,
    CONSTRAINT fkQuantidadeConcluintesRacaInfoConcluintes
        FOREIGN KEY (fkInfoConcluintes) REFERENCES info_concluintes(idInfoConcluintes)
);

CREATE TABLE quantidade_concluintes_sexo (
    idQuantidadeConcluintesSexo INT PRIMARY KEY AUTO_INCREMENT,
    feminino INT,
    masculino INT,
    fkInfoConcluintes INT NOT NULL,
    CONSTRAINT fkQuantidadeConcluintesSexoInfoConcluintes
        FOREIGN KEY (fkInfoConcluintes) REFERENCES info_concluintes(idInfoConcluintes)
);

CREATE TABLE quantidade_concluintes_turno (
    idQuantidadeConcluintesTurno INT PRIMARY KEY AUTO_INCREMENT,
    diurno INT,
    noturno INT,
    fkInfoConcluintes INT NOT NULL,
    CONSTRAINT fkQuantidadeConcluintesTurnoInfoConcluintes
        FOREIGN KEY (fkInfoConcluintes) REFERENCES info_concluintes(idInfoConcluintes)
);

CREATE TABLE quantidade_concluintes_rede (
    idQuantidadeConcluintesRede INT PRIMARY KEY AUTO_INCREMENT,
    redePublica INT,
    redePrivada INT,
    fkInfoConcluintes INT NOT NULL,
    CONSTRAINT fkQuantidadeConcluintesRedeInfoConcluintes
        FOREIGN KEY (fkInfoConcluintes) REFERENCES info_concluintes(idInfoConcluintes)
);

CREATE TABLE logs (
    idLogs INT PRIMARY KEY AUTO_INCREMENT,
    empresa VARCHAR(45),
    funcionario VARCHAR(45),
    nivel VARCHAR(10),
    mensagem VARCHAR(100),
    dataHora DATETIME
);

INSERT INTO instituicao
(idInstituicao, nome, cnpj, uf, cidade, dataCadastro, ativo)
VALUES
(1, 'Evolua', '00000000000008', 'SP', 'São Paulo', '2020-01-01', 1);

INSERT INTO codigos VALUES
(1, "1234567890", default, "2027-01-01 00:00:00", default, 1);

INSERT INTO cargo (idCargo, nome)
VALUES 
(1, 'Administrador'),
(2, 'Usuário'),
(3, 'Gestor'),
(4, 'Analista'),
(5, 'Coordenador'),
(6, 'Professor'),
(7, 'Estagiário');


INSERT INTO usuario
(idUsuario, nome, email, senha, ativo, fkInstituicao, fkCargo)
VALUES
(1, 'Julia', 'julia@teste.com', 'scrypt-v1$78178c6a5acd164835f1bcaa6798136d$5a90d90e5a4b76a85f91655312753f45016e614eeecd02678f9f4cb0ba4e1406f663debe89fa19e20f93d369b8577524208a9634765504771c6edfb9783b436a', 1, 1, 1),
(2, 'Vitor', 'vitor@teste.com', 'scrypt-v1$622c3cd172b93e58ad8b3c4648e7d610$144573a2113cb10847aaf86082998cecefd71f4053459c3a3bd2ee7d5ea60e62cc77691a895410f74ef18712794c610a305bbab06611ec03ab9bb02a3d29ab14', 1, 1, 1),
(3, 'Gi', 'gi@teste.com', 'scrypt-v1$4e50880b191c69e0214451005ee31eae$a611f2ea4629cfe61d1bc4c956c90d34ad2e3b792e6acd3ff5491b389cd1d3d5bc775cf58b1244a15afe3c90dea47784ddfd33f56355ac24451162426f02f3b5', 1, 1, 1),
(4, 'Lucas', 'lucas@teste.com', 'scrypt-v1$00d68768eccd160bc2016b3d576f0a3c$5481a31e631a08de9be62a53afaac38ed43508753ae3f70fab399332f01793590584a9d81e2806b0de0fddecdf26b1e95da9568d78b3123f5f25ac3c1f1891ba', 1, 1, 1),
(5, 'Pietro', 'pietro@teste.com', 'scrypt-v1$4d64526d944d2390bbcb42e1ede4112a$9a4ea4b1d1c3b70666348f9fc28fcbf30611d6bb07608226d73457703d4495d0de69318da71bc1ce43c5b70a2bcc42e4ced47e2d82a9dbe922a532cdee382ab6', 1, 1, 1),
(6, 'Everton', 'everton@teste.com', 'scrypt-v1$04b8a0d108c5c6784ceb8d3994992f32$b65e4cc5046fb7fa3b2f238a22766c904a62ac26f9487becff7c179902420585b73e890d0a5600152856e0ce71861e083138eb461f0540e5e133e658d0d31afc', 1, 1, 1);