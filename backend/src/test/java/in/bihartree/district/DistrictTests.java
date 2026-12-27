package in.bihartree.district;

import static org.assertj.core.api.Assertions.assertThat;

import in.bihartree.Browser;
import in.bihartree.IntegrationTest;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@IntegrationTest
class DistrictTests {

	@Autowired
	MockMvc mvc;

	@Test
	void anyoneCanListAll38DistrictsInEnglishAndHindi() throws Exception {
		var response = new Browser(mvc).visit("/api/districts");
		JsonNode districts = JsonMapper.shared().readTree(response.getContentAsString(StandardCharsets.UTF_8));

		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(districts.size()).isEqualTo(38);
		assertThat(districts.get(0).get("nameEn").asString()).isEqualTo("Araria");
		assertThat(districts.get(37).get("nameHi").asString()).isEqualTo("पश्चिमी चंपारण");
	}
}
