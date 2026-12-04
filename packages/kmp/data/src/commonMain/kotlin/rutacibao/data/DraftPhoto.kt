package rutacibao.data

import kotlin.io.encoding.Base64
import kotlin.io.encoding.ExperimentalEncodingApi
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int

/**
 * Encodes photo bytes as compact Base64 instead of JSON integer arrays (~3.4x smaller in
 * Keychain/Keystore chunks) while still decoding legacy JSON integer arrays without data loss.
 */
@OptIn(ExperimentalEncodingApi::class)
internal object Base64ByteArraySerializer : KSerializer<ByteArray> {
    override val descriptor: SerialDescriptor =
        PrimitiveSerialDescriptor("rutacibao.Base64ByteArray", PrimitiveKind.STRING)

    override fun serialize(encoder: Encoder, value: ByteArray) {
        encoder.encodeString(Base64.encode(value))
    }

    override fun deserialize(decoder: Decoder): ByteArray {
        val jsonDecoder = decoder as? JsonDecoder ?: return Base64.decode(decoder.decodeString())
        return when (val element = jsonDecoder.decodeJsonElement()) {
            is JsonPrimitive -> Base64.decode(element.content)
            is JsonArray -> ByteArray(element.size) { index -> (element[index] as JsonPrimitive).int.toByte() }
            else -> error("Expected Base64 string or byte array for DraftPhoto.jpeg")
        }
    }
}

/** Stable upload identity and normalized JPEG bytes, persisted with the outbox draft. */
@Serializable
public data class DraftPhoto(
    val requestId: String,
    @Serializable(with = Base64ByteArraySerializer::class)
    val jpeg: ByteArray,
) {
    override fun equals(other: Any?): Boolean =
        this === other || (other is DraftPhoto && requestId == other.requestId && jpeg.contentEquals(other.jpeg))

    override fun hashCode(): Int = 31 * requestId.hashCode() + jpeg.contentHashCode()
}
