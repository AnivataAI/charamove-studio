# MediaPipe Face Landmarker

`face_landmarker.task` is Google's face landmarker (float16, version 1), the model that `@mediapipe/tasks-vision` reads a face with: Apache-2.0 (`LICENSE`). It is as it is published at

    https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task

3,758,596 bytes, SHA-256 `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`.

It is packed with the app and read in `src/animate/face.worker.ts`; nothing is fetched. MediaPipe tells Google how it is used unless it is stopped: `src/animate/elsewhere.ts` refuses all that the worker would send out.
