# /catalogs (도록)
resource "aws_api_gateway_resource" "catalogs" {
  rest_api_id = aws_api_gateway_rest_api.this.id
  parent_id   = aws_api_gateway_rest_api.this.root_resource_id
  path_part   = "catalogs"
}

resource "aws_api_gateway_resource" "catalog_id" {
  rest_api_id = aws_api_gateway_rest_api.this.id
  parent_id   = aws_api_gateway_resource.catalogs.id
  path_part   = "{id}"
}

locals {
  catalog_resource_ids = {
    list = aws_api_gateway_resource.catalogs.id
    item = aws_api_gateway_resource.catalog_id.id
  }

  # GET은 공개, 나머지는 관리자 로그인 필요
  catalog_methods = {
    list_get    = { resource = "list", method = "GET" }
    list_post   = { resource = "list", method = "POST" }
    item_get    = { resource = "item", method = "GET" }
    item_put    = { resource = "item", method = "PUT" }
    item_delete = { resource = "item", method = "DELETE" }
  }
}

resource "aws_api_gateway_method" "catalogs" {
  for_each = local.catalog_methods

  rest_api_id   = aws_api_gateway_rest_api.this.id
  resource_id   = local.catalog_resource_ids[each.value.resource]
  http_method   = each.value.method
  authorization = each.value.method == "GET" ? "NONE" : "COGNITO_USER_POOLS"
  authorizer_id = each.value.method == "GET" ? null : aws_api_gateway_authorizer.cognito.id
}

resource "aws_api_gateway_integration" "catalogs" {
  for_each = local.catalog_methods

  rest_api_id             = aws_api_gateway_rest_api.this.id
  resource_id             = local.catalog_resource_ids[each.value.resource]
  http_method             = aws_api_gateway_method.catalogs[each.key].http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = var.lambda_invoke_arn
}

# CORS preflight
resource "aws_api_gateway_method" "catalogs_options" {
  for_each = local.catalog_resource_ids

  rest_api_id   = aws_api_gateway_rest_api.this.id
  resource_id   = each.value
  http_method   = "OPTIONS"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "catalogs_options" {
  for_each = local.catalog_resource_ids

  rest_api_id = aws_api_gateway_rest_api.this.id
  resource_id = each.value
  http_method = aws_api_gateway_method.catalogs_options[each.key].http_method
  type        = "MOCK"

  request_templates = {
    "application/json" = "{\"statusCode\": 200}"
  }
}

resource "aws_api_gateway_method_response" "catalogs_options" {
  for_each = local.catalog_resource_ids

  rest_api_id = aws_api_gateway_rest_api.this.id
  resource_id = each.value
  http_method = aws_api_gateway_method.catalogs_options[each.key].http_method
  status_code = "200"

  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Origin"  = true
  }

  response_models = {
    "application/json" = "Empty"
  }
}

resource "aws_api_gateway_integration_response" "catalogs_options" {
  for_each = local.catalog_resource_ids

  rest_api_id = aws_api_gateway_rest_api.this.id
  resource_id = each.value
  http_method = aws_api_gateway_integration.catalogs_options[each.key].http_method
  status_code = aws_api_gateway_method_response.catalogs_options[each.key].status_code

  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token'"
    "method.response.header.Access-Control-Allow-Methods" = "'GET,OPTIONS,POST,PUT,DELETE'"
    "method.response.header.Access-Control-Allow-Origin"  = "'*'"
  }
}
