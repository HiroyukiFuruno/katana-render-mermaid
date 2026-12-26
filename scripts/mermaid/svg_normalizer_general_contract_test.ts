import { registerBlockNormalizationContractTest } from "./svg_normalizer_general_block_contract";
import { registerHtmlParserContractTests } from "./svg_normalizer_general_html_parser_contract";
import { registerNormalizationContractTests } from "./svg_normalizer_general_normalization_contract";
import { registerSerializationContractTests } from "./svg_normalizer_general_serialization_contract";

registerNormalizationContractTests();
registerHtmlParserContractTests();
registerSerializationContractTests();
registerBlockNormalizationContractTest();
