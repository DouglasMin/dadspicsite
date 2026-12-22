# Lambda가 유휴 상태로 비활성화되는 것을 막는 일일 호출과 API 5xx 알람.
# 라이브 설정이 Terraform과 어긋나 있어(-target 적용 시 기존 리소스가 딸려 오지 않도록)
# module 출력 대신 data source로 Lambda를 참조한다.
data "aws_lambda_function" "api" {
  function_name = "${local.project_name}-api-${var.environment}"
}

resource "aws_cloudwatch_event_rule" "keep_active" {
  name                = "${local.project_name}-keep-active-${var.environment}"
  description         = "Daily health call so the API Lambda never goes idle"
  schedule_expression = "rate(1 day)"
}

resource "aws_cloudwatch_event_target" "keep_active" {
  rule  = aws_cloudwatch_event_rule.keep_active.name
  arn   = data.aws_lambda_function.api.arn
  input = jsonencode({ httpMethod = "GET", path = "/health" })
}

resource "aws_lambda_permission" "keep_active" {
  statement_id  = "AllowDailyKeepActive"
  action        = "lambda:InvokeFunction"
  function_name = data.aws_lambda_function.api.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.keep_active.arn
}

resource "aws_sns_topic" "alerts" {
  name = "${local.project_name}-alerts-${var.environment}"
}

resource "aws_cloudwatch_metric_alarm" "api_5xx" {
  alarm_name          = "${local.project_name}-api-5xx-${var.environment}"
  alarm_description   = "API Gateway returned 5xx errors"
  namespace           = "AWS/ApiGateway"
  metric_name         = "5XXError"
  dimensions          = { ApiName = "${local.project_name}-api-${var.environment}" }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}
