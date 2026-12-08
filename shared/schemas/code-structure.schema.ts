import { z } from "zod";

export const codeStructureFileTagSchema = z.enum([
	"route",
	"handler",
	"schema",
	"worker",
	"test",
	"config",
	"source",
]);
export type CodeStructureFileTag = z.infer<typeof codeStructureFileTagSchema>;

export const codeStructureLanguageSchema = z.enum([
	"typescript",
	"javascript",
	"unknown",
]);
export type CodeStructureLanguage = z.infer<typeof codeStructureLanguageSchema>;

export const codeStructureModuleKindSchema = z.enum([
	"esm",
	"commonjs",
	"mixed",
	"unknown",
]);
export type CodeStructureModuleKind = z.infer<
	typeof codeStructureModuleKindSchema
>;
