# Speech model for captions

`onnx-community/whisper-tiny.en` (OpenAI Whisper tiny, English, 8 bit quantized ONNX), copied from
https://huggingface.co/onnx-community/whisper-tiny.en at revision 794207fec2761281fe63a23a94b7e9f53a4efbc1.
Licence: Apache 2.0 (model repository), MIT (Whisper). It is run in the browser by
@huggingface/transformers 4.3.2 (Apache 2.0), loaded from cdn.jsdelivr.net when captions are first written.

Only the files the app loads are kept: the configs, the tokenizer, and the quantized encoder and merged decoder.
